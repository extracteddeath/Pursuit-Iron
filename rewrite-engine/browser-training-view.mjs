import {reviewDraftSetEffort} from './draft-set-effort.mjs';
import {reviewWorkoutBestSets} from './performance-records.mjs';
import {Fragment,createElement as h,useEffect,useId,useRef,useState,useMemo,useLayoutEffect} from 'react';
import {UiAction,UiCard,UiReviewBody,UiChoice,UiField,UiSectionTitle,UiSummary,UiTag,UiRootHeader,UiListItem,UiSearchField,UiBanner,UiWavyProgress,UiStatTile} from '../modules/ui-primitives.js';
import {TabBar} from '../modules/training-tab-bar.js';
import {Play,ChevronLeft,ChevronRight,Layers,History as HistoryIcon,Settings2,Activity,HardDrive,Dumbbell,Trophy,Check,Minus,Pencil,Pin,Flame,TrendingUp,X,Maximize2,Minimize2,MoreHorizontal,CheckCircle2,Target,Timer,Heart,Clock,Palette,Info,ChevronUp,ChevronDown,SkipForward,Search} from 'lucide-react';
import {continuousPreset} from './continuous-policy.mjs';
import {planWeekHistory} from './continuous-history.mjs';
import {coachPhaseOptions} from './coach-phase.mjs';
import {nextWorkoutFocusRow,groupAllowsResolve,groupAllowsUndo,groupFor} from './pair-runtime.mjs';
import {hasManualAmplifierHold,remainingWorkingLoadPresets,reviewRemainingWorkingLoad,reviewAverageWorkingDrafts,ordinaryPendingTargetEditable,manualWarmupContext,reviewLiveExerciseOrder,reviewLiveSequence,reviewLivePairOptions,hasLivePairOption,reviewLiveRosterOmission,workoutExerciseBySlot,issueWorkout,reduceWorkout,restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {addCalendarDays,dayNumber,validateCalendar,prepareCalendarFile,scheduleMode} from './training-calendar.mjs';
import {verifyEncryptedWorkspaceBackup} from './workspace-backup.mjs';
import {normalizeBuilderChoices,describeBuilderConstructionFailure,describeBuilderReviewRefusal,BUILDER_SPLITS,BUILDER_EQUIPMENT,DEFAULT_BUILDER_EQUIPMENT,BUILDER_MUSCLES,BUILDER_PHASES,BUILDER_PERCENTAGE_OPTIONS,builderPercentageOption,builderDays,CUSTOM_DAY_INTENTS,editBuilderTopology,removeBuilderBlock,unresolvedBuilderAnchors} from './browser-builder-choices.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {bodyweightBandsStarterAudit,bodyweightBandsMovementMode} from './bodyweight-bands-starter.mjs';
import {GARAGE_GYM_EQUIPMENT,garageGymStarterAudit,garageGymMovementEligible,TWO_DAY_DUMBBELL_EQUIPMENT,twoDayDumbbellStarterAudit} from './garage-gym-starter.mjs';
import {publicSplitName} from '../modules/next-engine/method-policy.js';
import {INJURY_REGIONS,defaultInjuryImpact} from './injury-journal.mjs';
import {THEMES,readPresentationTheme,applyPresentationTheme} from '../modules/presentation-theme.js';
import {uiNextEnabled,setUiNextEnabled} from './ui-choice.mjs';
import {m3eColorRoles} from '../modules/m3e-foundation.js';
import {requiresManualPrescriptionReview} from './manual-prescription-issuance.mjs';
import {manualProgramPrescriptionBounds,personalExerciseOrderEditable,personalAuthoredRestEditable,personalMethodSwitchBounds} from './prescription-policy.mjs';
import {programRestEditable} from './plan-operations.mjs';
import {WorkoutExerciseRail,OriginalWorkoutLineup,OriginalWorkoutTimerFace} from '../modules/workout-exercise-rail.js';
import {OriginalRestCard} from '../modules/workout-rest-actions.js';
import {OriginalSetHeader,OriginalSetControls,OriginalEffortChoices,OriginalWorkoutTools,selectNumericInput as selectWorkoutNumericInput,dismissWorkoutNumericSelection,workoutNumericEnter,OriginalActualStepButton} from '../modules/original-workout-set-table.js';
import {HomeWeekStripSurface} from '../modules/home-week-strip-surface.js';
import {OriginalPlanView,OriginalPlanVolumeCard} from '../modules/original-plan-view.js';
import {OriginalLibraryFilters,OriginalLibraryRows,OriginalLibraryEmpty,OriginalLibraryTools} from '../modules/original-library-surfaces.js';
import {PlateCalcSheet} from '../modules/loading-calculator.js';
import {SessionChoiceDialog} from '../modules/session-choice-dialog.js';
import {GlobalSearchSheet} from '../modules/global-search.js';
import {validExerciseSetupFields} from './training-profile.mjs';
import {validBenchAngle,benchAngleLabel,attachmentDisplayLabel,equipmentSetupLabel,PULLEY_POSITIONS,validPulleyPosition,pulleyPositionLabel,setupScopeDisplayLabel,indexSetupScopeLabels} from './gym-registry.mjs';
import {reviewPlateLoading,loadHundredths,loadAtOrBelow,nextLoadAbove,resolveLoadInventory} from './load-inventory.mjs';
import {reviewProgression} from './double-progression.mjs';
import {supportsLengthenedPartials} from './technique-policy.mjs';
import {readLoadingNumber} from '../modules/calculator-estimates.js';
import {holdWorkoutScreenAwake,readKeepAwakePreference,writeKeepAwakePreference,screenWakeLockSupported,readRestVibrationPreference,writeRestVibrationPreference} from '../modules/mobile-lifecycle.js';
import {OriginalAppFrame} from '../modules/original-app-frame.js';
import {planCustomCatalog,continuousPersonalRestScope,continuousPersonalRestSelection,continuousPersonalMethodReviewWeek} from './custom-exercise-catalog.mjs';
import {projectOriginalPlan,projectOriginalWeekVolume} from './original-plan-read-model.mjs';
import {OriginalProgressTabs,OriginalProgressEmpty,OriginalLoggedVolume} from '../modules/original-progress-surfaces.js';
import {CHANGELOG,CHANGELOG_HIGHLIGHTS} from '../modules/release-notes.js';
import {YouSettingsHub,OriginalProfileIdentity,OriginalProfileStrength,OriginalProfileMilestones,AchievementDetailSheet,readProfilePrefs,saveProfileCardName,saveProfileShareChoices,PROFILE_SHARE_CHOICES,ProfileShareCard,exportProfileCard,readChartPins,saveChartPins} from '../modules/original-you-settings.js';

// Isolated replacement screen candidate. The controller owns all training
// data; this component owns presentation and transient form inputs only.
// No incumbent App.js, engine-api.js, storage access or prescription math.
const label=id=>String(id??'').replace(/[_:-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const attachmentChoiceLabel=(id,ids=[])=>{
    const name=attachmentDisplayLabel(id);
    return ids.some(other=>other!==id&&attachmentDisplayLabel(other)===name)?name+' ('+id+')':name;
};
const setupScopeText=(identity,labels,peers=[])=>setupScopeDisplayLabel(identity,labels,peers);
const setupScopePeers=(scopes,field)=>indexSetupScopeLabels(scopes.map(identity=>({identity,labels:identity[field]})));
const attachmentPresets=['none','default','rope','straight_bar','ez_bar','v_bar','d_handle','single_handle','ankle_strap','lat_bar','neutral_grip'];
// Small schematic references for known registered attachment IDs. Unknown
// equipment receives text, never a guessed illustration.
function AttachmentFigure({id}){
    const shapes={
        rope:'M32 8 V15 M32 15 C22 20 21 29 15 37 M32 15 C42 20 43 29 49 37 M11 36 L18 40 M46 40 L53 36',
        straight:'M32 8 V23 M8 25 H56 M8 22 V28 M56 22 V28',
        straight_bar:'M32 8 V23 M8 25 H56 M8 22 V28 M56 22 V28',
        ez_bar:'M32 8 V20 M6 27 L16 20 L25 29 L32 23 L39 29 L48 20 L58 27',
        v_bar:'M32 8 V15 L13 37 M32 15 L51 37 M9 34 L17 41 M47 41 L55 34',
        d_handle:'M32 7 V14 L15 34 H49 Z',
        single_handle:'M32 7 V14 L15 34 H49 Z',
        ankle_strap:'M32 7 V13 M17 21 Q32 10 47 21 L47 34 Q32 44 17 34 Z M24 23 H40 V33 H24 Z',
        lat_bar:'M32 7 V22 M5 33 L14 22 H50 L59 33',
        neutral_grip:'M32 7 V15 M15 18 H49 M15 18 V35 M49 18 V35 M15 29 V38 M49 29 V38'
    };
    if(!Object.hasOwn(shapes,id))return null;
    return h('svg',{viewBox:'0 0 64 48',width:64,height:48,fill:'none',stroke:'currentColor',strokeWidth:3,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,'data-attachment-figure':id},h('path',{d:shapes[id]}));
}
// Quick choices are a presentation of existing registered IDs, not new setup
// identities. The full selector remains available for all variants.
function RegisteredAngleChoices({variants,value,disabled,onChange,context='switch'}){
    const angles=variants.filter(x=>validBenchAngle(x.benchAngleDegrees)).sort((a,b)=>a.benchAngleDegrees-b.benchAngleDegrees);
    if(angles.length<2||angles.length>6)return null;
    const baseName=x=>x.label??x.equipmentLabel??x.id;
    const sameName=angles.every(x=>baseName(x)===baseName(angles[0])&&!validPulleyPosition(x.pulleyPosition));
    return h('div',{role:'group','aria-label':'Registered bench angles','data-registered-angle-choices':true},
        h('p',{className:'wpb-rewrite-support'},'Registered bench angles'),
        h('div',{className:'wpb-attachment-choices'},angles.map(x=>{
            const duplicate=angles.some(other=>other.id!==x.id&&other.benchAngleDegrees===x.benchAngleDegrees);
            const title=(sameName&&!duplicate?benchAngleLabel(x.benchAngleDegrees):equipmentSetupLabel(x))+
                (duplicate?' ('+x.id+')':'');
            return h(UiChoice,{key:x.id,type:'button',kind:'filter',selected:value===x.id,disabled,
                [context==='start'?'data-start-angle-choice':'data-switch-angle-choice']:x.id,onClick:()=>onChange(x.id)},title);
        })));
}
// Group presentation only. Each option retains its exact registered ID.
function groupedSetupOptions(variants,currentId,currentLabel='Current'){
    const buckets=[
        ['Bench angles',variants.filter(x=>validBenchAngle(x.benchAngleDegrees))],
        ['Pulley positions',variants.filter(x=>!validBenchAngle(x.benchAngleDegrees)&&validPulleyPosition(x.pulleyPosition))],
        ['Other registered equipment',variants.filter(x=>!validBenchAngle(x.benchAngleDegrees)&&!validPulleyPosition(x.pulleyPosition))]
    ].filter(([,items])=>items.length);
    const option=x=>h('option',{key:x.id,value:x.id},equipmentSetupLabel(x)+
        (variants.some(other=>other.id!==x.id&&equipmentSetupLabel(other)===equipmentSetupLabel(x))?' ('+x.id+')':'')+
        (x.id===currentId?' · '+currentLabel:''));
    return buckets.length===1?buckets[0][1].map(option):
        buckets.map(([title,items])=>h('optgroup',{key:title,label:title},items.map(option)));
}
function BenchAnglePresets({value,disabled,onChange}){
    return h('div',{role:'group','aria-label':'Common bench angles',className:'wpb-attachment-choices'},
        [0,15,30,45,60,90].map(degrees=>h(UiChoice,{key:degrees,type:'button',kind:'filter',selected:value!==''&&Number(value)===degrees,
            disabled,'data-bench-angle-preset':degrees,onClick:()=>onChange(String(degrees))},degrees+'°')));
}
function AttachmentChoices({ids,value,disabled,onChange,context='switch'}){
    if(!ids.length)return null;
    if(ids.length===1)return context==='start'?null:h('p',{'data-single-attachment':ids[0]},'Attachment: '+attachmentChoiceLabel(ids[0],ids));
    if(ids.length>8&&context==='start')return null; // full start selector already present
    if(ids.length>8)return h('label',null,'Attachment',h(UiField,{as:'select',value,disabled,onChange:e=>onChange(e.target.value)},ids.map(id=>h('option',{key:id,value:id},attachmentChoiceLabel(id,ids)))));
    return h('div',{role:'group','aria-label':'Attachment','data-attachment-choices':true},
        h('p',null,'Attachment'),
        h('div',{className:'wpb-attachment-choices'},ids.map(id=>h(UiChoice,{key:id,kind:'filter',selected:value===id,disabled,[context==='start'?'data-start-attachment-choice':'data-attachment-choice']:id,onClick:()=>onChange(id),className:'wpb-attachment-choice'},
            h('span',{className:'wpb-attachment-choice-body'},h(AttachmentFigure,{id}),h('span',null,attachmentChoiceLabel(id,ids)))))));
}
function RegisteredAttachmentReferences({ids}){
    const known=ids.filter(id=>id!=='none'&&id!=='default');
    if(!known.length)return null;
    return h('div',{'data-registered-attachment-references':true,className:'wpb-attachment-references'},
        known.map(id=>h('div',{key:id,className:'wpb-attachment-choice-body'},h(AttachmentFigure,{id}),h('small',null,attachmentChoiceLabel(id,ids)))));
}
// Group only identical explicit attachment lists within the same gym for
// presentation. Each setup retains its own ID and default attachment.
function RegisteredSetupLibrary({variants,exercise}){
    const groups=new Map();
    for(const v of variants){
        const key=JSON.stringify([v.gymId,[...v.attachments].sort()]);
        const group=groups.get(key)??{gymLabel:v.gymLabel,ids:v.attachments,variants:[]};
        group.variants.push(v);groups.set(key,group);
    }
    const duplicateName=v=>variants.some(other=>other!==v&&other.gymId===v.gymId&&equipmentSetupLabel(other)===equipmentSetupLabel(v));
    const duplicateGym=v=>variants.some(other=>other.gymId!==v.gymId&&other.gymLabel===v.gymLabel);
    return h('div',{className:'wpb-registered-setup-groups'},[...groups.entries()].map(([key,group])=>
        h('div',{key,className:'wpb-registered-setup-group','data-registered-setup-group':true},
            group.variants.map(v=>h('div',{key:v.gymId+':'+v.equipmentInstanceId,'data-registered-equipment':v.equipmentInstanceId,className:'wpb-registered-setup-row'},
                h('strong',null,v.gymLabel+(duplicateGym(v)?' ('+v.gymId+')':'')+' · '+equipmentSetupLabel(v)+(duplicateName(v)?' ('+v.equipmentInstanceId+')':'')),
                v.isDefault&&h(UiTag,null,'Default setup'),
                v.benchAngleDegrees===undefined&&(exercise.equipment??[]).includes('bench')&&h('p',null,benchAngleLabel(undefined)),
                v.pulleyPosition===undefined&&(exercise.equipment??[]).includes('cable')&&h('p',null,pulleyPositionLabel(undefined)),
                h('p',null,'Default attachment: '+attachmentChoiceLabel(v.defaultAttachmentId,v.attachments)))),
            (group.ids.length>1||group.ids.some(id=>id!=='none'&&id!=='default'))&&h('div',{'data-shared-registered-attachments':true},
                h('p',{className:'wpb-rewrite-support'},group.variants.length>1?'Available attachments for each setup above':'Available attachments'),
                h(RegisteredAttachmentReferences,{ids:group.ids}),
                group.ids.filter(id=>id==='none'||id==='default').map(id=>h('p',{key:id},attachmentChoiceLabel(id,group.ids)))))));
}
function PulleyPositionInput({title,value,disabled,onChange,fieldId}){
    return h('label',null,title,h(UiField,{as:'select',value,disabled,'data-pulley-position-field':fieldId,onChange:e=>onChange(e.target.value)},
        h('option',{value:''},'Not recorded'),PULLEY_POSITIONS.map(id=>h('option',{key:id,value:id},pulleyPositionLabel(id)))));
}
function AttachmentIdInput({title,value,disabled,onChange,required=false}){
    const id=useId();
    return h('label',null,title,h(UiField,{value,disabled,required,list:id,onChange:e=>onChange(e.target.value)}),
        h('datalist',{id},attachmentPresets.map(a=>h('option',{key:a,value:a,label:attachmentDisplayLabel(a)}))));
}
const action=(title,onClick,disabled=false,variant='tonal',props={})=>
    h(UiAction,{variant,onClick,disabled,...props},title);
const phaseTitle=phase=>({mixed_accumulation:'Strength + hypertrophy',hypertrophy_accumulation:'Hypertrophy',strength_accumulation:'Strength',peak:'Peak',recovery:'Recovery'}[phase]??label(phase));
const phasePurpose=phase=>({
    hypertrophy_accumulation:'Build muscle with productive working volume and repeatable exercise exposures.',
    strength_accumulation:'Prioritize strength practice while retaining productive accessory work.',
    peak:'Reduce fatigue and maintain practiced movements for stronger performance.',
    recovery:'Reduce training stress before returning to productive work.'
}[phase]??'Review the actual prescribed sessions for this training block.');
const manualField=(slot,position,field)=>JSON.stringify(['manual-target',slot,position,field]);
function ManualTargetFields({exercise,unit,busy}){
    const p=exercise.prescription,bodyweight=p.loadingMode==='bodyweight';
    return h('fieldset',{'data-manual-targets':exercise.slotId},
        h('legend',null,'Review saved working sets'),
        h('p',null,'Use the starting load above for all sets, or enter individual loads here. Rep and effort targets stay within your saved prescription. Nothing starts until you confirm the workout.'),
        Array.from({length:exercise.sets},(_,i)=>{
            const band=p.legacyEffortProfile?.ranges[i]??p.manualRirRange??[p.rir,p.rir],position=i+1;
            const number=(field,title,props)=>h('label',null,title,h(UiField,{name:manualField(exercise.slotId,position,field),type:'number',disabled:busy,...props}));
            return h('div',{key:position,'data-manual-target-position':position},
                h('strong',null,'Set '+position),
                bodyweight?h('p',null,'Bodyweight'):number('load','Load override ('+unit+')',{min:0,step:'0.01',placeholder:'Starting load'}),
                number('reps','Reps',{min:p.reps[0],max:p.reps[1],step:1,required:true,defaultValue:p.reps[0]}),
                number('rir','RIR',{min:band[0],max:band[1],step:1,required:true,defaultValue:band[1]}));
        }));
}
const target=t=>t?`${t.load===null?'Choose weight during workout':t.load+' '+t.unit} · ${t.reps} reps · ${t.rir===null?'RIR not set':t.rir+' RIR'}`:'Not issued';
// Presentation only: preserve the issued or recorded number, unit and effort.
const physicalTarget=(exerciseId,t)=>{
    if(!t)return target(t);
    const exercise=EXERCISES.find(e=>e.id===exerciseId),mode=bodyweightBandsMovementMode(exercise);
    const convention=(mode==='bodyweight'||garageGymMovementEligible(exercise)&&exercise.flags.bodyweight)&&t.load===0?'Zero added weight':mode==='external_load'?'Nominal band resistance':'';
    return target(t)+(convention?' · '+convention:'');
};
// A comparison is a presentation of the exact reviewed values, never a
// recomputation or a substitute for the controller's approval fingerprint.
function ProgramChangeComparison({before,after,description,methodChange=false}){
    return h('div',{className:'wpb-program-change-comparison','data-program-change-comparison':true,'data-reviewed-progression-method':methodChange||undefined,role:'group','aria-label':description},
        h('h4',{className:'wpb-program-change-metric','data-program-change-metric':true},description),
        h('div',{className:'wpb-program-change-before'},h('span',{className:'wpb-program-change-label'},'Before'),
            h('strong',{'data-program-change-before':true},before)),
        h('span',{className:'wpb-program-change-arrow','aria-hidden':true},'→'),
        h('div',{className:'wpb-program-change-after'},h('span',{className:'wpb-program-change-label'},'After'),
            h('strong',{'data-program-change-after':true},after)));
}
function ProgramOrderComparison({before,after,names,afterLabel='After:'}){
    return h('div',{className:'wpb-program-order-comparison','data-program-order-comparison':true,role:'group','aria-label':'Exercise order'},
        ...[['Before:',before,'before'],[afterLabel,after,'after']].map(([title,ids,kind])=>
            h('div',{key:kind,className:'wpb-program-order-'+kind},
                h('h4',null,title),
                h('ol',{'data-program-order-list':kind},ids.map(id=>h('li',{key:id,'data-program-order-review-slot':id},names.get(id)??label(id)))))));
}
const section=(title,children,sectionKey,scope='program')=>h(UiCard,{as:'section',className:'wpb-rewrite-card',
    ...(typeof sectionKey==='string'?{['data-'+scope+'-section']:sectionKey,tabIndex:-1,'aria-label':title}:{})},
    h(UiSectionTitle,null,title),children);
// Presentation of controller-owned prescriptions; no legacy calculation or inferred loads.
const exerciseName=id=>EXERCISES.find(e=>e.id===id)?.name??label(id);
const planExerciseName=(plan,id)=>plan?.customCatalogSnapshots?.find(s=>s.entry.id===id)?.entry.name??exerciseName(id);
const sessionIntentName=intent=>({chest_back:'Chest + Back',shoulders_arms:'Shoulders + Arms'}[intent]??label(intent));
const sessionName=session=>session?.label&&session.label!==session.dayId?session.label:(session?.intent?sessionIntentName(session.intent):'Training session');
const reviewedSessionName=session=>session?.label&&session.label!==session.dayId?session.label:
    session?.intent?(/^d[1-6]$/.test(session.dayId)?'Day '+session.dayId.slice(1)+' · ':'')+sessionIntentName(session.intent):label(session?.dayId);
function sessionOutline(session,plan=null){
    return h('ul',{className:'wpb-home-outline-list'},session.exercises.map(e=>h('li',{key:e.slotId,className:'wpb-m3-outline-row'},
        h('span',null,planExerciseName(plan,e.exerciseId)),h('strong',null,e.sets+'×'+(e.prescription?.reps?.join('–')??'reviewed')))));
}
// Civil calendar projection of the selected rewrite plan. Flexible training never invents a weekday assignment.
function RewriteHomeWeek({view,onOpenPlan}){
    const today=view.calendar.today,day=dayNumber(today);
    if(day===null)return null;
    const monday=n=>n-((n+3)%7+7)%7;
    const first=monday(day),entries=view.plan.calendar.entries;
    const trained=entries.filter(e=>e.status==='completed').map(e=>dayNumber(e.completedOn??e.date)).filter(n=>n!==null&&n<=day);
    const scheduled=new Set(entries.filter(e=>['planned','issued'].includes(e.status)&&e.date!==null).map(e=>e.date));
    const completedDays=new Set(trained),completedWeeks=new Set(trained.map(monday));
    let streak=0,cursor=completedWeeks.has(first)?first:first-7;
    while(completedWeeks.has(cursor)){streak++;cursor-=7;}
    const labels=['M','T','W','T','F','S','S'];
    const days=labels.map((label,i)=>{
        const n=first+i,date=addCalendarDays(today,n-day),d=new Date(n*86400000);
        return {t:n,label,date:d.getUTCDate(),name:d.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'}),
            trained:completedDays.has(n),scheduled:scheduled.has(date),today:n===day,future:n>day};
    });
    const week=view.plan.weeks.find(w=>w.id===view.nextSession?.weekId);
    const strict=view.calendar.mode==='strict';
    const planned=strict?entries.filter(e=>e.status!=='skipped'&&dayNumber(e.date)!==null&&dayNumber(e.date)>=first&&dayNumber(e.date)<=first+6).length:week?.sessions.length??0;
    return h(HomeWeekStripSurface,{strip:{days,streak,atRisk:!completedWeeks.has(first)&&streak>0,trainedThisWeek:days.filter(d=>d.trained).length},
        planned,weekLabel:week?'Week '+week.absoluteWeek+' of '+view.plan.weeks.at(-1).absoluteWeek:'Training week',
        onOpenPlan,flexible:!strict,coverageLabel:strict?'Selected plan · calendar records':'Selected plan · flexible schedule'});
}
// Authored workout draft and routine picker: no automatic load or plan
// construction. Only the rewritten controller may review and issue rows.
function freestyleManualStockFromForm(option,data){
    if(!option.deferredStock)return null;
    const unit=option.unit??data.get('manualUnit'),parts=String(data.get('manualLoads')??'').split(',').map(x=>x.trim());
    if(data.get('confirmManualStock')!=='on'||!['lb','kg'].includes(unit)||!parts.length||parts.length>100||
        parts.some(x=>!/^\d+(?:\.\d{1,2})?$/.test(x)||Number(x)<=0||Number(x)>5000))return null;
    const loads=[...new Set(parts.map(Number))].sort((a,b)=>a-b);
    return loads.includes(Number(data.get('load')))?{kind:'exact',unit,loads}:null;
}
function FreestyleManualStockFields({option,busy}){
    const d=option.deferredStock;
    return h('div',{'data-freestyle-manual-stock':true},
        h('p',null,'Saved loads are incomplete. Confirm only the weights available on this exact equipment today. Gym settings stay unchanged.'),
        h('p',null,'Loading basis: '+d.convention.replaceAll('_',' ')+(d.minimum!==undefined?' · minimum '+d.minimum:'')+(d.maximum!==undefined?' · maximum '+d.maximum:'')+(d.increment!==undefined?' · increment '+d.increment:'')),
        option.unit===null&&h('label',null,'Load unit',h(UiField,{as:'select',name:'manualUnit',defaultValue:'',required:true,disabled:busy},h('option',{value:''},'Choose unit'),h('option',{value:'lb'},'lb'),h('option',{value:'kg'},'kg'))),
        h('label',null,'Available loads'+(option.unit?' ('+option.unit+')':''),h(UiField,{name:'manualLoads',placeholder:'20, 25, 30',required:true,disabled:busy})),
        h('label',null,'Working load',h(UiField,{name:'load',type:'number',min:0.01,max:5000,step:0.01,required:true,disabled:busy})),
        h('label',null,h(UiField,{type:'checkbox',name:'confirmManualStock',required:true,disabled:busy}),'These loads are available for this workout only.'));
}
function FreestyleRoutineStock({routine,options,busy,onReview}){
    const [error,setError]=useState('');
    const exact=q=>options.find(o=>['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>q[k]===o[k]));
    const needed=routine.choices.filter(q=>exact(q)?.deferredStock);
    const available=routine.choices.every(q=>exact(q)&&q.targets.every(t=>exact(q).deferredStock?(exact(q).unit===null||exact(q).unit===t.unit):exact(q).unit===t.unit&&exact(q).loads.includes(t.load)));
    if(!needed.length)return null;
    return h('form',{'data-freestyle-routine-stock':routine.routineId,onSubmit:e=>{
        e.preventDefault();const data=new FormData(e.currentTarget),stockConfirmations=[];
        for(const [i,q] of needed.entries()){
            const raw=String(data.get('stock-'+i)??'').split(',').map(v=>v.trim());
            if(data.get('confirm-'+i)!=='on'||!raw.length||raw.length>100||raw.some(v=>!/^\d+(?:\.\d{1,2})?$/.test(v)||Number(v)<=0||Number(v)>5000)){
                setError('Enter and confirm today’s available loads for each exercise.');return;
            }
            const loads=[...new Set(raw.map(Number))].sort((a,b)=>a-b),unit=q.targets[0].unit;
            if(q.targets.some(t=>t.unit!==unit||!loads.includes(t.load))){setError('Every saved working weight must be available. No targets have been changed.');return;}
            stockConfirmations.push({slotId:q.slotId,manualInventory:{kind:'exact',unit,loads}});
        }
        setError('');onReview({routineId:routine.routineId,stockConfirmations});
    }},h('p',null,'Confirm equipment for this workout. Saved sets, weights, reps and rest stay unchanged. Automatic progression requires verified registered stock.'),
    needed.map((q,i)=>h('fieldset',{key:q.slotId,disabled:busy||!available,'data-routine-stock-slot':q.slotId},
        h('legend',null,exact(q).name+' · '+equipmentSetupLabel(exact(q))+' · '+attachmentDisplayLabel(q.attachmentId)),
        h('p',null,'Saved working loads: '+[...new Set(q.targets.map(t=>t.load))].join(', ')+' '+q.targets[0].unit),
        h('label',null,'Available loads ('+q.targets[0].unit+')',h(UiField,{name:'stock-'+i,required:true,placeholder:'25, 30, 35'})),
        h('label',null,h(UiField,{type:'checkbox',name:'confirm-'+i,required:true}),'Available for this workout only.'))),
    !available&&h('p',{role:'alert'},'Some saved equipment or target weights are unavailable. Review your gym or author a new workout.'),
    error&&h('p',{role:'alert'},error),
    h(UiAction,{type:'submit',variant:'tonal',disabled:busy||!available,'data-freestyle-reconfirm-routine':routine.routineId},'Review routine with confirmed loads'));
}
function FreestylePanel({dashboard,review,routineReview,busy,onReview,onStart,onCancel,onRoutineReview,onRoutineAccept,onRoutineCancel,onClose,onGyms,onInvalidate}){
    useEffect(()=>()=>onInvalidate(),[onInvalidate]);
    const [choices,setChoices]=useState([]),[selected,setSelected]=useState(''),[source,setSource]=useState(''),[routineName,setRoutineName]=useState(''),[stockError,setStockError]=useState('');
    const options=dashboard.options??[],routines=dashboard.routines??[],sources=dashboard.sources??[];
    const displayName=id=>review?.state?.issuance?.exercises?.find(e=>e.identity.exerciseId===id)?.customCatalog?.entry.name??options.find(o=>o.exerciseId===id)?.name??exerciseName(id);
    const gyms=[...new Map(options.map(o=>[o.gymId,o.gymLabel])).entries()];
    const [emptyGym,setEmptyGym]=useState(''),chosenEmptyGym=emptyGym||gyms[0]?.[0]||'';
    const option=selected===''?null:options[Number(selected)];
    const sameGym=o=>!choices.length||choices[0].gymId===o.gymId;
    const add=e=>{
        e.preventDefault();if(!option||busy||!sameGym(option))return;
        const d=new FormData(e.currentTarget),sets=Number(d.get('sets')),load=d.get('load')===''?(option.loads?.length===1&&option.loads[0]===0?0:null):Number(d.get('load')),reps=Number(d.get('reps')),rir=Number(d.get('rir')),restSeconds=Number(d.get('rest'));
        if(['sets','reps','rir','rest'].some(k=>typeof d.get(k)!=='string'||!d.get(k).trim())){
            setStockError('Enter the set targets before adding this exercise.');return;
        }
        const manualInventory=freestyleManualStockFromForm(option,d);
        if(option.deferredStock&&!manualInventory){setStockError('Enter the available loads, choose one for your sets, and confirm them.');return;}
        if(!Number.isSafeInteger(sets)||sets<1||sets>20||!(load===null&&!option.deferredStock&&option.loads.some(n=>n>0)||(manualInventory?.loads??option.loads).includes(load))||!Number.isSafeInteger(reps)||reps<1||reps>100||
            !Number.isSafeInteger(rir)||rir<0||rir>10||!Number.isSafeInteger(restSeconds)||restSeconds<0||restSeconds>900||choices.length>=30){
            setStockError('Check the set targets and available load. Nothing was added to the workout.');return;
        }
        const {exerciseId,gymId,equipmentInstanceId,attachmentId}=option,unit=manualInventory?.unit??option.unit;
        setChoices(old=>[...old,{exerciseId,gymId,equipmentInstanceId,attachmentId,...(manualInventory?{manualInventory}:{}),targets:Array.from({length:sets},()=>({load,reps,rir,restSeconds,unit}))}]);
        setStockError('');setSelected('');
    };
    const exactSetup=q=>{
        const match=options.find(o=>['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>o[k]===q[k]));
        if(!match)return [q.gymId,q.equipmentInstanceId,q.attachmentId].join(' · ');
        const attachmentIds=options.filter(o=>o.exerciseId===q.exerciseId&&o.gymId===q.gymId&&o.equipmentInstanceId===q.equipmentInstanceId).map(o=>o.attachmentId);
        return [match.gymLabel,equipmentSetupLabel(match),attachmentChoiceLabel(q.attachmentId,attachmentIds)].join(' · ');
    };
    const rowText=q=>{
        const describe=t=>(t.load===null?'Choose weight during workout':t.load===0?'Bodyweight (0 added '+t.unit+')':t.load+' '+t.unit)+' × '+t.reps+' @ '+t.rir+' RIR · '+t.restSeconds+'s rest';
        const descriptions=q.targets.map(describe),same=descriptions.every(v=>v===descriptions[0]);
        return displayName(q.exerciseId)+' · '+q.targets.length+' '+(q.targets.length===1?'set':'sets')+' · '+
            (same?descriptions[0]:descriptions.map((v,i)=>'Set '+(i+1)+': '+v).join('; '))+(q.manualInventory?' · This workout only: '+q.manualInventory.loads.join(', ')+' '+q.manualInventory.unit:'')+' · '+exactSetup(q);
    };
    const sourceEntry=sources.find(s=>s.workoutId===source);
    const pairSummary=(groups,choices)=>groups?.length?h('div',{'data-freestyle-saved-pairs':true},h('strong',null,groups.every(g=>g.kind==='superset')?'Alternating supersets':groups.some(g=>g.kind==='superset')?'Exercise pairs · alternating and sequential':'Sequential pairs · ordinary rest'),h('ul',null,groups.map(g=>h('li',{key:g.id},g.optionIds.map(id=>{const q=choices.find(x=>x.slotId===id);return q?displayName(q.exerciseId)+' ('+q.targets.length+' sets)':id;}).join(g.kind==='superset'?' ↔ ':' → '),g.kind==='superset'?' · alternate sets; '+g.schedule.transitionSeconds+'s transition; confirm both stations are available. Original recovery retained.':'')))):null;
    return h(UiCard,{className:'wpb-rewrite-card wpb-freestyle-panel','data-freestyle-panel':true},
        h('div',{className:'wpb-rewrite-freestyle-header'},h(UiSectionTitle,null,'Freestyle'),
            h(UiAction,{variant:'icon','data-icon-only':true,'data-freestyle-close':true,'aria-label':'Close Freestyle',title:'Close Freestyle',disabled:busy,onClick:onClose},h(X,{size:22,'aria-hidden':true}),h('span',{className:'wpb-m3-visually-hidden'},'Close Freestyle'))),
        h('p',{className:'wpb-rewrite-support'},review?'Review this unscheduled workout before starting. Your training program stays unchanged.':routineReview?'Review the saved routine change. Your completed workouts stay unchanged.':'Train outside your program. Your scheduled workouts stay unchanged. Choose exact equipment and enter your own targets.'),
        review?h(UiReviewBody,{'data-freestyle-start-review':true},
            h('h3',{tabIndex:-1},'Review workout'),h('p',{className:'wpb-rewrite-freestyle-review-dose'},review.workingSets+' working sets · no scheduled session'),
            review.state.issuance.freestyle.reconfirmedRoutine&&h('p',{'data-freestyle-reconfirmed-routine':true},'Saved routine · confirmed loads for this workout only. All authored targets stay unchanged.'),
            review.request.emptyGymId?h('p',null,'Start the workout clock with no exercises. Add exercises as you train at '+(gyms.find(([id])=>id===review.request.emptyGymId)?.[1]??'the reviewed gym')+'.'):h('ul',{className:'wpb-rewrite-freestyle-review-rows'},review.request.choices.map(q=>{const name=displayName(q.exerciseId),full=rowText(q);return h('li',{key:q.slotId},h('strong',null,name),h('span',null,full.slice(name.length)));})),
            pairSummary(review.state.issuance.executionGroups,review.request.choices),
            review.progression&&h('div',{'data-freestyle-progression-review':true},
                h('h4',null,'Reviewed progression'),h('p',null,'Only this workout changes. Your saved routine remains unchanged. Extra sets are excluded.'),
                review.state.issuance.freestyle.pairedRoutine&&h('p',{'data-freestyle-paired-progression':true},'Both exercises use the same verified completed sequence. The pair stays intact for this progressed workout. Use ordinary routine reuse to edit pairs.'),
                review.state.issuance.executionGroups?.some(g=>g.kind==='superset')&&h('p',{'data-freestyle-superset-progression':true},'Exact alternating order and recorded completion intervals match the saved transition and recovery requirements. These intervals do not prove time spent resting.'),
                review.progression.decisions.map(d=>h('div',{key:d.slotId,'data-freestyle-progression-slot':d.slotId,'data-progression-action':d.action},
                    h('strong',null,displayName(d.exerciseId)),h('p',null,d.previous.load+' '+d.unit+' × '+d.previous.reps+' → '+d.next.load+' '+d.unit+' × '+d.next.reps+' · '+d.sets+' sets'),
                    h('p',null,d.reason),d.stockEvidence&&h('p',{'data-progression-stock':true},
                        d.stockEvidence.nextRegisteredLoad===null?(d.previous.load===0?'Bodyweight only · rep progression, no added weight':'No higher registered load'):('Next registered load: '+d.stockEvidence.nextRegisteredLoad+' '+d.unit+(d.stockEvidence.withinTenPercent?' · within 10%':' · exceeds 10%'))),
                    d.sourceCompletedAt&&h('p',null,'Verified session: '+new Date(d.sourceCompletedAt).toLocaleString()),
                    d.actualSets&&h('p',null,'Actual sets: '+d.actualSets.map(s=>s.status??(s.load+' '+d.unit+' × '+s.reps+' @ '+s.rir+' RIR')).join(' · '))))),
            action('Start reviewed Freestyle',onStart,busy,'primary',{'data-freestyle-confirm-start':true}),
            action('Cancel Freestyle review',onCancel,busy,'text')):
        routineReview?h(UiReviewBody,{'data-freestyle-routine-review':routineReview.request.action},
            h('h3',{tabIndex:-1},routineReview.request.action==='save'?'Save routine?':'Remove routine?'),
            h('p',null,'Completed workouts and your training program stay unchanged.'),
            routineReview.event.routine&&h('div',null,h('strong',null,routineReview.event.routine.name),
                h('ul',null,routineReview.event.routine.choices.map(q=>h('li',{key:q.slotId},rowText(q)))),pairSummary(routineReview.event.routine.executionGroups,routineReview.event.routine.choices)),
            action('Confirm routine change',onRoutineAccept,busy,'primary',{'data-freestyle-confirm-routine':true}),
            action('Cancel routine change',onRoutineCancel,busy,'text')):
        h('div',null,
            h('h3',null,'New workout'),
            choices.length>0&&h('ul',{'data-freestyle-draft':true},choices.map((q,i)=>h('li',{key:i},rowText(q),
                action('Remove exercise',()=>setChoices(old=>old.filter((_,j)=>j!==i)),busy,'text',{'aria-label':'Remove '+displayName(q.exerciseId)+' from draft'})))),
            !options.length?h('div',null,h('p',null,'Register an exercise and available loads in your gym before starting.'),action('Set up gym',onGyms,busy,'tonal')):
            h('div',null,
                h('label',null,'Exercise and equipment',h(UiField,{as:'select',value:selected,disabled:busy,'data-freestyle-exercise':true,onChange:e=>{setSelected(e.target.value);setStockError('');}},
                    h('option',{value:''},'Choose exercise'),options.map((o,i)=>h('option',{key:i,value:String(i),disabled:!sameGym(o)},o.name+' · '+o.gymLabel+' · '+equipmentSetupLabel(o)+' · '+attachmentChoiceLabel(o.attachmentId,options.filter(x=>x.exerciseId===o.exerciseId&&x.gymId===o.gymId&&x.equipmentInstanceId===o.equipmentInstanceId).map(x=>x.attachmentId))+' · '+(o.deferredStock?'Confirm loads':o.unit))))),
                option&&sameGym(option)&&h('form',{key:selected,onSubmit:add,'data-freestyle-exercise-form':true,'data-freestyle-setup-instance':option.equipmentInstanceId,'data-freestyle-setup-attachment':option.attachmentId},
                    h('div',{'data-freestyle-selected-setup':true},h('p',null,exactSetup(option)),h(AttachmentFigure,{id:option.attachmentId})),
                    h('label',null,'Working sets',h(UiField,{name:'sets',type:'number',min:1,max:20,defaultValue:3,required:true,disabled:busy})),
                    option.deferredStock?h(FreestyleManualStockFields,{option,busy}):h('label',null,option.loads.length===1&&option.loads[0]===0?'External load (bodyweight)':'Load ('+option.unit+')',h(UiField,{as:'select',name:'load',defaultValue:'',disabled:busy},h('option',{value:''},option.loads.length===1&&option.loads[0]===0?'Bodyweight · no added load':'Choose during workout'),option.loads.map(n=>h('option',{key:n,value:String(n)},n===0?'Bodyweight · 0 added '+option.unit:n)))),
                    stockError&&h('p',{role:'alert'},stockError),
                    h('label',null,'Reps',h(UiField,{name:'reps',type:'number',min:1,max:100,defaultValue:10,required:true,disabled:busy})),
                    h('label',null,'RIR',h(UiField,{name:'rir',type:'number',min:0,max:10,defaultValue:2,required:true,disabled:busy})),
                    h('label',null,'Rest seconds',h(UiField,{name:'rest',type:'number',min:0,max:900,defaultValue:90,required:true,disabled:busy})),
                    h(UiAction,{type:'submit',variant:'tonal',disabled:busy||choices.length>=30,'data-freestyle-add-draft':true},'Add to workout'))),
            action('Review Freestyle workout',()=>onReview({choices}),busy||!choices.length,'primary',{'data-freestyle-review-start':true}),
            !choices.length&&gyms.length>0&&h('div',null,
                gyms.length>1&&h('label',null,'Gym for empty workout',h(UiField,{as:'select',value:chosenEmptyGym,disabled:busy,onChange:e=>setEmptyGym(e.target.value)},gyms.map(([id,name])=>h('option',{key:id,value:id},name)))),
                action('Start empty workout',()=>onReview({choices:[],emptyGymId:chosenEmptyGym}),busy||!chosenEmptyGym,'tonal',{'data-freestyle-empty-start':true})),
            h('h3',null,'Saved routines'),
            !routines.length&&h('p',null,'No saved routines yet. Save a completed Freestyle workout below.'),
            routines.map(r=>h('div',{key:r.routineId,className:'wpb-freestyle-routine','data-freestyle-routine':r.routineId},h('strong',null,r.name),
                r.executionGroups?.length&&h('p',null,r.executionGroups.some(g=>g.kind==='superset')?'Saved alternating supersets · progression requires the latest exact completed alternating sequence, registered stock and sufficient recorded recovery intervals.':'Saved sequential pairs · retain order and rest. Progression requires registered stock and the latest exact completed pair.'),
                h(FreestyleRoutineStock,{routine:r,options,busy,onReview}),
                pairSummary(r.executionGroups,r.choices),
                h('p',null,r.choices.length+' '+(r.choices.length===1?'exercise':'exercises')+' · '+r.choices.reduce((n,q)=>n+q.targets.length,0)+' sets'),
                !r.choices.some(q=>options.some(o=>o.deferredStock&&['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>q[k]===o[k])))&&h('div',null,
                    action('Review routine workout',()=>onReview({routineId:r.routineId}),busy,'tonal',{'data-freestyle-reuse':r.routineId}),
                    action('Review progression',()=>onReview({routineId:r.routineId,progression:true}),busy,'tonal',{'data-freestyle-progress-routine':r.routineId})),
                action('Remove routine',()=>onRoutineReview({action:'remove',routineId:r.routineId,saveOperationId:r.saveOperationId}),busy,'text',{'data-freestyle-remove':r.routineId}))),
            sources.length>0&&h('form',{'data-freestyle-save-form':true,onSubmit:e=>{e.preventDefault();if(sourceEntry&&routineName.trim())onRoutineReview({action:'save',sourceWorkoutId:sourceEntry.workoutId,sourceRevision:sourceEntry.revision,name:routineName.trim()});}},
                h('h3',null,'Save a completed workout'),
                h('label',null,'Completed Freestyle workout',h(UiField,{as:'select',value:source,required:true,disabled:busy,onChange:e=>setSource(e.target.value),'data-freestyle-source':true},
                    h('option',{value:''},'Choose workout'),sources.map(s=>h('option',{key:s.workoutId,value:s.workoutId},new Date(s.finishedAt).toLocaleString()+' · '+s.exerciseCount+' exercises · '+s.workingSets+' sets')))),
                h('label',null,'Routine name',h(UiField,{name:'routineName',value:routineName,maxLength:80,required:true,disabled:busy,onChange:e=>setRoutineName(e.target.value)})),
                h(UiAction,{type:'submit',variant:'tonal',disabled:busy||!sourceEntry||!routineName.trim(),'data-freestyle-save':true},'Review save routine'))));
}

function RewriteTodayHero({view,name,busy,onReview,onResume,onPlan,onCoach,weekStrip,children}){
    const next=view.nextSession,active=view.activeWorkout;
    const [outlineOpen,setOutlineOpen]=useState(true),outlineId=useId(),startHelpId=useId();
    if(!next&&!active){
        const boundary=view.mode?.coaching&&view.plan.continuous&&view.plan.weeks.length>0&&view.plan.weeks.every(w=>w.status==='completed');
        if(boundary)return h(Fragment,null,h(UiCard,{className:'wpb-hero wpb-home-hero','data-today-continuous-boundary':true,'data-active-program-id':view.plan.id},
            h('h2',null,'Training block complete'),
            h('p',{className:'wpb-home-workout-context'},name??'Saved training'),
            h('p',null,'Review your completed training and the next block before continuing.'),
            view.plan.futureBlockIntent&&h('p',{'data-today-future-draft':true},'You have saved future preferences to review. They are not active yet.'),
            action('Review next training block',onCoach,busy,'primary',{'data-rewrite-destination':'Coach'}),
            action('View completed plan',onPlan,busy,'text')),weekStrip);
        return h(Fragment,null,h(UiCard,{className:'wpb-hero wpb-home-hero'},h('h2',null,'No remaining workouts'),action('Open program and cycles',onPlan,busy,'primary')),weekStrip);
    }
    const week=next&&view.plan.weeks.find(w=>w.id===next.weekId);
    const seconds=week?.audit?.days?.find(d=>d.dayId===next.session.dayId)?.seconds;
    const rows=active?.rows.filter(r=>r.kind==='working');
    const sets=next?.session.exercises.reduce((n,e)=>n+e.sets,0);
    return h(Fragment,null,h(UiCard,{className:'wpb-hero wpb-home-hero','data-rewrite-today-hero':true,
        'data-home-active-workout':active?true:undefined,'data-active-program-id':view.plan.id},
        h('div',{className:'wpb-home-session-summary wpb-rewrite-home-summary','data-today-session-heading':true},
            h('h2',{className:'wpb-home-workout-title','data-next-session':next?.session.dayId},sessionName(next?.session)),
            h('p',{className:'wpb-home-workout-context pi-t-caption-mt2'},
                h('span',{'data-active-program-name':true},name??'Saved training'),next?' · '+phaseTitle(next.phase)+' · Week '+next.absoluteWeek:''),
            active&&h('p',{className:'wpb-home-workout-context','data-today-active-status':true},'Workout in progress'),
            h('dl',{className:'wpb-today-task-metrics','data-today-task-metrics':true},
                ...(active?[[rows.filter(r=>r.status==='performed').length,'Sets logged'],[rows.filter(r=>r.status==='pending').length,'Sets remaining']]:[[next.session.exercises.length,'Exercises'],[sets,'Working sets'],...(Number.isFinite(seconds)?[[Math.ceil(seconds/60)+' min','Estimated time']]:[])]).map(([value,title])=>h('div',{key:title},h('dt',null,title),h('dd',null,value))))),
        active?h(UiAction,{variant:'primary',className:'wpb-primary-action',disabled:busy,onClick:onResume},h(Play,{size:18,fill:'currentColor'}),'Resume workout'):
            view.canStart?h(UiAction,{variant:'primary',className:'wpb-primary-action',disabled:busy,onClick:onReview,'data-today-start-review':true,'aria-describedby':startHelpId},h(Play,{size:18,fill:'currentColor'}),'Start workout'):
                h('p',{role:'status'},'Not scheduled for today'),
        !active&&next&&view.canStart&&h('p',{id:startHelpId,className:'wpb-rewrite-today-start-help'},'Review equipment and working sets before starting.')),weekStrip,
        next&&h(UiCard,{as:'section',className:'wpb-rewrite-card wpb-today-outline-surface','data-today-outline-surface':true,'aria-label':'Session outline'},h('div',{className:'wpb-home-session-outline'},
            h('h3',{className:'wpb-rewrite-outline-heading'},h(UiAction,{variant:'text',className:'wpb-home-outline-toggle',
                'aria-expanded':outlineOpen,'aria-controls':outlineId,'data-today-outline-toggle':true,
                onClick:()=>setOutlineOpen(open=>!open)},h('strong',null,'Session outline'),
                h('span',null,next.session.exercises.length+' exercises'),h(ChevronDown,{size:18,'aria-hidden':true}))),
            h('div',{id:outlineId,hidden:!outlineOpen,'data-today-outline-content':true},sessionOutline(next.session,view.plan))),children));
}
const PRIMARY_PAGE={home:'Home',plan:'Plan',progress:'Progress',library:'Exercises',profile:'Profile'};
const PRIMARY_TAB={Home:'home',Plan:'plan',Program:'plan',Coach:'plan',Workout:'home',Progress:'progress',History:'progress',Lifts:'progress',Volume:'progress',Body:'progress',Strength:'progress',Exercises:'library',Alternatives:'plan',Profile:'profile',Settings:'profile',Gyms:'profile',Recovery:'profile',Data:'profile',Notes:'home','Workout equipment':'home'};
const PAGE_TITLE={Home:'Today',Coach:'Coach',Profile:'You',History:'Progress',Lifts:'Progress',Volume:'Progress',Body:'Progress',Strength:'Progress'};
const PROGRESS_PAGES={Progress:'overview',History:'sessions',Lifts:'progress',Volume:'volume',Body:'body',Strength:'strength'};
const PROGRESS_DESTINATIONS={overview:'Progress',sessions:'History',progress:'Lifts',volume:'Volume',body:'Body'};
function DestinationRows({page,onNavigate,busy}){
    const routes={Plan:[['Program','Program and cycles',Layers]]}[page]??[];
    if(!routes.length)return null;
    return h(UiCard,{className:'wpb-program-create-list','aria-label':'Related destinations'},routes.map(([target,title,Icon])=>
        h(UiListItem,{key:target,disabled:busy,onClick:()=>onNavigate(target),'data-rewrite-destination':target,
            leading:h(Icon,{size:20,'aria-hidden':true}),headline:title,trailing:h(ChevronRight,{size:18,'aria-hidden':true})})));
}
const SETTINGS_SECTIONS=[
    {title:'Training',rows:[
        ['preferences','Training preferences','Programming choices and review permissions',Target],
        ['gyms','Gyms & equipment','Saved gyms, machines and loading inventory',Dumbbell],
        ['exercises','Your exercises','Create, edit and archive personal exercises',Pencil],
        ['injuries','Injuries & recovery','Recovery journal and reviewed adjustments',Heart]
    ]},
    {title:'Workout experience',rows:[
        ['workout','During a workout','Rest alerts, warm-ups and live review',Timer],
        ['reminders','Training reminders','Export dated workouts to your calendar',Clock]
    ]},
    {title:'App preferences',rows:[
        ['appearance','Appearance','Theme and colors',Palette],
        ['engine','Training engine','Active engine and available verified upgrades',Settings2]
    ]},
    {title:'Data & support',rows:[
        ['data','Data & backup','Export, restore and share programs',HardDrive],
        ['about','About Pursuit Iron','Version, workspace and local diagnostics',Info]
    ]}
];
const SETTINGS_TITLES=Object.fromEntries(SETTINGS_SECTIONS.flatMap(g=>g.rows.map(([key,title])=>[key,title])));
function SettingsDirectory({busy,onSelect,query,setQuery}){
    const searchRef=useRef(null);
    const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const groups=SETTINGS_SECTIONS.map(g=>({...g,rows:g.rows.filter(([key,headline,supporting])=>
        terms.every(t=>[key,headline,supporting,g.title].join(' ').toLowerCase().includes(t)))})).filter(g=>g.rows.length);
    const count=groups.reduce((n,g)=>n+g.rows.length,0);
    return h('div',{className:'wpb-you-settings','data-rewrite-settings-directory':true,'aria-label':'Settings sections'},
        h('label',{htmlFor:'rewrite-settings-search'},'Find a setting'),
        h(UiSearchField,{ref:searchRef,id:'rewrite-settings-search',value:query,maxLength:120,disabled:busy,
            'data-settings-search':true,onChange:e=>setQuery(e.target.value),clearLabel:'Clear settings search',
            onClear:busy?null:()=>{setQuery('');searchRef.current?.focus({preventScroll:true});}}),
        terms.length>0&&h('p',{role:'status','data-settings-search-count':true},count+' matching '+(count===1?'setting':'settings')),
        groups.map(({title,rows})=>h('section',{key:title,'aria-label':title},
            h(UiSectionTitle,{className:'wpb-settings-title'},title),
            h(UiCard,{className:'wpb-you-settings-group'},rows.map(([key,headline,supporting,Icon])=>
                h(UiListItem,{key,className:'wpb-you-settings-row',disabled:busy,
                    onClick:()=>onSelect(key),'data-settings-directory-key':key,
                    leading:h(Icon,{size:18,'aria-hidden':true}),headline,supporting,
                    trailing:h(ChevronRight,{size:18,'aria-hidden':true})}))))),
        !groups.length&&h('p',{'data-settings-search-empty':true},'No matching settings. Try a different search.'));
}
// Canonical catalog projection, not a legacy exercise/store adapter. A multi-primary
// movement appears once; selecting one of its primary muscles retains that movement.
const libraryPrimary=e=>Object.keys(e.muscles??{}).filter(id=>e.muscles[id].role==='primary');
function ScopedExerciseGoal({scope,goal,record,busy,locked,review,onReview,onAccept,onCancel}){
    const targetLoad=goal?.targetLoad??null,heaviest=record?.value??null;
    const proposed=review?.proposal.request.event.value.targetLoad;
    const formKey=scope.id+':'+(goal?.eventId??'new');
    return h('section',{className:'wpb-exercise-goal','data-exercise-goal':scope.id,'data-goal-load':targetLoad??'','data-goal-reached':targetLoad!==null&&heaviest!==null&&heaviest>=targetLoad},
        h('h3',null,'Exercise goal'),
        h('p',{className:'wpb-rewrite-support'},'Goal for this exact gym, equipment and attachment only. It tracks your heaviest verified working-set load and never changes your prescribed weights.'),
        targetLoad!==null&&h('p',null,'Goal: '+targetLoad+' '+scope.unit+(heaviest!==null?' · best '+heaviest+' '+scope.unit+(heaviest>=targetLoad?' · reached':''):' · no verified load')),
        locked?h('p',null,'Finish your active workout to change a goal.'):
        review?h('div',{'data-exercise-goal-review':true},
            h('p',null,proposed===null?'Remove this goal?':(targetLoad===null?'Set goal to ':'Change goal to ')+proposed+' '+scope.unit+'?'),
            action('Confirm exercise goal',()=>onAccept(scope.id),busy,'primary'),
            action('Cancel goal review',onCancel,busy,'text')):
        h('form',{key:formKey,className:'wpb-exercise-goal-editor',onSubmit:event=>{
            event.preventDefault();const parsed=readLoadingNumber(new FormData(event.currentTarget).get('goalLoad'),{max:10000});
            if(parsed.status==='valid'&&parsed.value>0)onReview({scope:scope.id,targetLoad:parsed.value},goal?.eventId??null);
        }},
            h('label',null,'Target load ('+scope.unit+')',h(UiField,{name:'goalLoad',type:'number',min:'0.01',max:10000,step:'0.01',required:true,defaultValue:targetLoad??'',disabled:busy})),
            action('Review exercise goal',undefined,busy,'tonal',{type:'submit'}),
            targetLoad!==null&&action('Remove exercise goal',()=>onReview({scope:scope.id,targetLoad:null},goal.eventId),busy,'text')));
}
function CustomExerciseDefinitions({definitions,review,busy,locked,onLoad,onReview,onAccept,onCancel,dedicated=false}){
    const [mode,setMode]=useState(null),[name,setName]=useState(''),[base,setBase]=useState(''),[notes,setNotes]=useState(''),[archived,setArchived]=useState(false);
    const existing=definitions?.find(x=>x.exerciseId===mode);
    const begin=x=>{setMode(x?.exerciseId??'new');setName(x?.name??'');setBase(x?.baseExerciseId??'');setNotes(x?.notes??'');};
    const stop=()=>{setMode(null);onCancel();};
    const disabled=busy||locked||!!review;
    const changed=!existing||name.trim()!==existing.name||notes!==existing.notes;
    return h(dedicated?'section':'details',{'data-custom-exercise-library':true,...(dedicated?{className:'wpb-rewrite-card','data-rewrite-custom-settings':true}:{})},
        h(dedicated?UiSectionTitle:UiSummary,dedicated?null:{variant:'disclosure'},'Custom exercise definitions'),
        h('p',null,'Save a personal name, reference movement and setup notes. Eligible movements can be used in reviewed workouts and compatible automatic programs with exact registered equipment. Existing plans and workout history retain their saved snapshots.'),
        !definitions?action('Load custom definitions',onLoad,busy,'tonal'):
            h('div',null,
                h('label',null,h(UiField,{type:'checkbox',checked:archived,onChange:e=>setArchived(e.target.checked)}),'Show archived definitions'),
                action('Create custom definition',()=>begin(null),disabled||!!mode,'tonal'),
                definitions.filter(x=>archived||!x.archived).map(x=>h(UiCard,{key:x.exerciseId,className:'wpb-rewrite-card','data-custom-definition':x.exerciseId},
                    h('strong',null,x.name),h('p',null,'Reference: '+exerciseName(x.baseExerciseId)+(x.archived?' · Archived':'')),
                    x.notes&&h('p',null,x.notes),
                    action('Edit definition',()=>begin(x),disabled||!!mode,'text'),
                    action(x.archived?'Review restore definition':'Review archive definition',()=>onReview({exerciseId:x.exerciseId,name:x.name,baseExerciseId:x.baseExerciseId,notes:x.notes,archived:!x.archived},x.eventId),disabled||!!mode,'text'))),
                mode&&h('form',{'data-custom-definition-form':true,onSubmit:e=>{e.preventDefault();if(name.trim()&&base&&changed&&!disabled)onReview({
                    ...(existing?{exerciseId:existing.exerciseId}:{}),name:name.trim(),baseExerciseId:base,notes,archived:existing?.archived??false},existing?.eventId??null);}},
                    h('label',null,'Custom exercise name',h(UiField,{name:'customExerciseName',value:name,maxLength:80,disabled,onChange:e=>setName(e.target.value)})),
                    h('label',null,'Reference movement',h(UiField,{as:'select',name:'customExerciseBase',value:base,disabled:disabled||!!existing,onChange:e=>setBase(e.target.value)},
                        h('option',{value:''},'Choose canonical reference'),[...EXERCISES].sort((a,b)=>a.name.localeCompare(b.name)).map(e=>h('option',{key:e.id,value:e.id},e.name)))),
                    h('label',null,'Setup notes',h(UiField,{as:'textarea',name:'customExerciseNotes',value:notes,maxLength:2000,disabled,onChange:e=>setNotes(e.target.value)})),
                    action('Review custom definition',undefined,disabled||!name.trim()||!base||!changed,'primary',{type:'submit'}),
                    action('Discard definition edits',stop,busy,'text',{type:'button'})),
                review&&h('div',{'data-custom-definition-review':true},
                    h('h3',null,'Review personal definition'),
                    h('p',null,review.proposal.request.event.value.name+' · '+exerciseName(review.proposal.request.event.value.baseExerciseId)),
                    h('p',null,review.proposal.request.event.value.archived?'Archive without deleting its identity or revision history.':'Save the reviewed name and setup notes; no program or workout changes.'),
                    h('p',null,review.proposal.request.event.value.notes),
                    action('Save reviewed definition',async()=>{await onAccept();setMode(null);},busy,'primary'),
                    action('Cancel definition review',onCancel,busy,'text'))));
}
// Bounded, explicitly authored local illustrations. Never infer a pose from
// a muscle group, a custom exercise name, or the old engine's identifiers.
const MOVEMENT_FIGURES=Object.freeze({
    db_curl:{name:'Dumbbell Curl',equipment:'dumbbell',
        description:'Standing dumbbell curl, side view.'},
    cable_curl:{name:'Cable Curl',equipment:'cable',
        description:'Standing cable curl, side view.'},
    db_lateral_raise:{name:'Dumbbell Lateral Raise',equipment:'dumbbell',motion:'lateral_raise',
        description:'Standing dumbbell lateral raise, front view.'},
    cable_lateral_raise:{name:'Cable Lateral Raise',equipment:'cable',motion:'lateral_raise',
        description:'Single-arm cable lateral raise, front view.'},
    cable_triceps:{name:'Cable Triceps Extension',equipment:'cable',motion:'pushdown',
        description:'High-pulley cable triceps pushdown, side view.'},
    db_rdl:{name:'Dumbbell Romanian Deadlift',equipment:'dumbbell',motion:'hip_hinge',
        description:'Dumbbell hip hinge, side view, with the near weight shown.'},
    'db-floor-press':{name:'Dumbbell Floor Press',equipment:'dumbbell',motion:'floor_press',
        description:'Dumbbell floor press, side view, with the near weight shown.'},
    incline_db_press:{name:'Incline Dumbbell Press',equipment:'dumbbell_bench',motion:'incline_db_press',
        description:'Incline dumbbell press on a supported bench, side view, with the near arm and weight shown. This example shows a 30-degree bench, not a required setup.'},
    pullup:{name:'Pull-Up',equipment:'pullup_bar',motion:'pullup',
        description:'Bodyweight pull-up, front view. Use a secure pull-up bar. No added weight is shown.'},
    db_calf_raise:{name:'Dumbbell Calf Raise',equipment:'dumbbell',motion:'calf_raise',
        description:'Standing dumbbell calf raise on level ground, side view, with the near weight shown.'},
    barbell_bench:{name:'Barbell Bench Press',equipment:'barbell_bench',motion:'barbell_bench',
        description:'Flat barbell bench press, side view, with the near plate and arm shown. Use suitable safeties or a spotter.'},
    back_squat:{name:'Back Squat',equipment:'barbell_rack',motion:'back_squat',
        description:'Barbell back squat, side view, with the near plate and leg shown. Use a suitable rack and safety supports.'},
    conventional_deadlift:{name:'Conventional Deadlift',equipment:'barbell',motion:'conventional_deadlift',
        description:'Conventional deadlift from the floor. The side view shows the near arm, leg and plate.'},
    rdl:{name:'Romanian Deadlift',equipment:'barbell',motion:'rdl',
        description:'Barbell Romanian deadlift from standing. The side view shows a hip hinge with the plate clear of the floor.'},
    barbell_ohp:{name:'Barbell Overhead Press',equipment:'barbell_rack',motion:'barbell_ohp',
        description:'Standing barbell overhead press from a rack. The side view shows the near arm and plate.'}
});
const hasMovementFigure=exercise=>!exercise.custom&&Object.hasOwn(MOVEMENT_FIGURES,exercise.id);
function MovementFigure({reference}){
    const model=MOVEMENT_FIGURES[reference.id];
    const [expanded,setExpanded]=useState(false),[playing,setPlaying]=useState(false),[cycle,setCycle]=useState(0);
    const phase=(1-Math.cos(cycle*2*Math.PI))/2;
    const [reduced,setReduced]=useState(()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true);
    const playingNow=useRef(false),frameStop=useRef(null),committedCycle=useRef(0);
    useLayoutEffect(()=>{committedCycle.current=cycle;},[cycle]);
    // A queued animation render can otherwise commit after the discrete
    // pause event has already published aria-pressed=false. Freeze at the
    // last visible pose, superseding any pending frame state as well.
    const pause=()=>{playingNow.current=false;frameStop.current?.();setCycle(committedCycle.current);setPlaying(false);};
    const togglePlayback=()=>{if(playingNow.current)pause();else{playingNow.current=true;setPlaying(true);}};
    useEffect(()=>{
        const media=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
        if(!media)return;
        const update=()=>{setReduced(media.matches);if(media.matches)pause();};
        update();media.addEventListener?.('change',update);
        return ()=>media.removeEventListener?.('change',update);
    },[]);
    useEffect(()=>{
        if(!expanded||!playing||reduced)return;
        // Preserve both the visible pose and direction on resume.
        const offset=committedCycle.current;
        let raf=0,start=null,disposed=false;
        const stop=()=>{if(raf)cancelAnimationFrame(raf);raf=0;};
        frameStop.current=stop;
        const tick=now=>{
            if(disposed||!playingNow.current||document.hidden)return;
            if(start===null)start=now;
            setCycle((offset+(now-start)/3600)%1);
            raf=requestAnimationFrame(tick);
        };
        const visibility=()=>{stop();if(document.hidden)pause();else if(playingNow.current){start=null;raf=requestAnimationFrame(tick);}};
        document.addEventListener('visibilitychange',visibility);visibility();
        return ()=>{disposed=true;stop();if(frameStop.current===stop)frameStop.current=null;document.removeEventListener('visibilitychange',visibility);};
    },[expanded,playing,reduced]);
    if(!model)return null;
    // Fixed shoulder, elbow and forearm length; no generated or prescribed motion.
    const elbow=[105,95],angle=(82-142*phase)*Math.PI/180;
    const hand=[elbow[0]+31*Math.cos(angle),elbow[1]+31*Math.sin(angle)];
    const limb={fill:'none',stroke:'currentColor',strokeWidth:9,strokeLinecap:'round',strokeLinejoin:'round'};
    const cable=model.equipment==='cable',lateral=model.motion==='lateral_raise',pushdown=model.motion==='pushdown';
    // High-pulley pushdown: stationary upper arm and fixed-length forearm.
    // This is one illustrative setup, not an inferred attachment prescription.
    const pushElbow=[111,85],pushAngle=(-20+105*phase)*Math.PI/180,
        pushHand=[pushElbow[0]+34*Math.cos(pushAngle),pushElbow[1]+34*Math.sin(pushAngle)];
    const raiseAngle=(8+75*phase)*Math.PI/180;
    const raiseArm=side=>{
        const shoulder=[100+side*15,56],a=cable&&side===-1?8*Math.PI/180:raiseAngle,
            elbow=[shoulder[0]+side*25*Math.sin(a),shoulder[1]+25*Math.cos(a)],
            wrist=[elbow[0]+side*24*Math.sin(a-.1),elbow[1]+24*Math.cos(a-.1)];
        return h('g',{key:side,'data-figure-raise-arm':side},
            h('path',{d:'M'+shoulder.join(' ')+' L'+elbow.join(' ')+' L'+wrist.join(' '),...limb,stroke:cable&&side===-1?'currentColor':'var(--pi-color-active, #b6a8ef)'}),
            h('circle',{cx:elbow[0],cy:elbow[1],r:3,fill:'currentColor'}),
            cable?(side===1?h('g',{'data-figure-cable':true,fill:'none',stroke:'currentColor',strokeWidth:2},
                h('rect',{x:20,y:29,width:12,height:123,rx:3}),h('circle',{cx:32,cy:149,r:4}),
                h('path',{d:'M32 149 L'+wrist.join(' '),'data-figure-cable-line':true,strokeWidth:1.5}),
                h('path',{d:'M'+(wrist[0]-4)+' '+wrist[1]+' h8',strokeWidth:4,strokeLinecap:'round'})):null):
                h('g',{'data-figure-dumbbell':true,stroke:'currentColor',strokeWidth:3,fill:'none',transform:'translate('+wrist.join(' ')+')'},
                    h('path',{d:'M-10 0 H10'}),h('rect',{x:-13,y:-7,width:6,height:14,rx:2}),h('rect',{x:7,y:-7,width:6,height:14,rx:2})));
    };
    // Side-view compound figures: explicitly authored joints and apparatus.
    // The near arm and weight are shown; the far side is occluded in this projection.
    const hinge=model.motion==='hip_hinge',floorPress=model.motion==='floor_press',pullup=model.motion==='pullup',calfRaise=model.motion==='calf_raise';
    const rad=n=>n*Math.PI/180,point=(p,l,a)=>[p[0]+l*Math.cos(rad(a)),p[1]+l*Math.sin(rad(a))];
    const path=(...points)=>'M'+points.map(p=>p.join(' ')).join(' L');
    const dumbbell=(at,rotation=0)=>h('g',{'data-figure-dumbbell':true,stroke:'currentColor',strokeWidth:3,fill:'none',
        transform:'translate('+at.join(' ')+') rotate('+rotation+')'},h('path',{d:'M-10 0 H10'}),
        h('rect',{x:-13,y:-7,width:6,height:14,rx:2}),h('rect',{x:7,y:-7,width:6,height:14,rx:2}));
    // Feet fixed, knees soften, hips shift posteriorly; trunk and arm
    // lengths remain fixed. The load hangs beneath the shoulder.
    const ankle=[104,150],knee=point(ankle,31,-88-5*phase),
        hip=point(knee,32,-94-31*phase),shoulder=point(hip,42,-86+58*phase),
        head=point(shoulder,17,-86+58*phase),hingeWrist=point(shoulder,45,90);
    // Floor-supported torso, fixed shoulder, length-preserving elbow
    // extension; forearm is vertical at the lower endpoint and aligns
    // with the upper arm at the top. Do not depict a bench or barbell.
    const pressShoulder=[75,127],pressAngle=58-148*phase,
        pressElbow=point(pressShoulder,26,pressAngle),pressWrist=point(pressElbow,26,-90);
    // Pull-up, front projection. Both hands are fixed to the bar;
    // equal-length upper/forearm segments meet at an outward elbow.
    // The trunk rises with the shoulders; there is no added weight.
    const pullShoulderY=93-57*phase,pullHeadY=pullShoulderY-19;
    const pullArm=side=>{
        const wrist=[100+side*32,28],s=[100+side*17,pullShoulderY],dx=wrist[0]-s[0],dy=wrist[1]-s[1],d=Math.hypot(dx,dy),
            offset=Math.sqrt(Math.max(0,35*35-d*d/4)),mid=[(wrist[0]+s[0])/2,(wrist[1]+s[1])/2],
            elbow=[mid[0]+side*(-dy/d)*offset,mid[1]+side*(dx/d)*offset];
        return h('g',{key:side,'data-figure-pull-arm':side},
            h('path',{'data-figure-pull-upper':side,d:path(s,elbow),...limb}),
            h('path',{'data-figure-pull-forearm':side,d:path(elbow,wrist),...limb,stroke:'var(--pi-color-active, #b6a8ef)'}),
            h('circle',{'data-figure-fixed-grip':side,cx:wrist[0],cy:wrist[1],r:5,fill:'currentColor'}));
    };
    // Standing calf raise, side projection on level ground. The forefoot
    // stays planted, heel rises, and the near-side dumbbell stays beside
    // the body. No step, machine or unstable elevated support is assumed.
    const toe=[112,151],heel=point(toe,25,-175+40*phase),calfAnkle=point(heel,8,-90),
        calfKnee=point(calfAnkle,28,-90),calfHip=point(calfKnee,28,-90),
        calfShoulder=point(calfHip,39,-90),calfHead=point(calfShoulder,15,-90),
        calfWrist=point(calfShoulder,43,86);
    // Exact side projections of the canonical flat bench and back squat.
    // The bar is seen end-on, so one plate and sleeve are shown. No
    // paused, Smith, incline or front-squat variants are inferred.
    const benchPress=model.motion==='barbell_bench',backSquat=model.motion==='back_squat';
    const benchShoulder=[76,106],benchElbow=point(benchShoulder,26,62-152*phase),benchGrip=point(benchElbow,26,-90);
    // Incline dumbbell press has its own fixed angled support and seat.
    // The near shoulder is fixed against the backrest. Both arm segments
    // retain their length and the weight follows the grip, not the bench.
    const inclineShoulder=[79,84],inclineHip=point(inclineShoulder,42,30),
        inclineElbow=point(inclineShoulder,26,48-138*phase),inclineGrip=point(inclineElbow,26,-90),
        inclineHead=point(inclineShoulder,17,210),inclineBackTop=point(inclineShoulder,18,210),
        inclineBackBottom=point(inclineShoulder,45,30),inclineSupportTop=[inclineBackTop[0]-5,inclineBackTop[1]+9],
        inclineSupportEnd=[inclineBackBottom[0]-5,inclineBackBottom[1]+9];
    const canvas='var(--pi-color-canvas, Canvas)';
    const plateEnd=at=>h('g',{'data-figure-barbell-end':true,transform:'translate('+at.join(' ')+')',fill:'none',stroke:'currentColor'},
        h('circle',{r:13,strokeWidth:3,fill:canvas,fillOpacity:.85}),h('circle',{r:3.5,strokeWidth:2}),h('path',{d:'M-2 0 H2',strokeWidth:2}));
    // Fixed ankle/foot and equal thigh/shin lengths, solved from the
    // hip position. Knee stays forward of the ankle in this projection.
    const squatAnkle=[112,150],squatHip=[110-20*phase,83+28*phase],
        sx=squatHip[0]-squatAnkle[0],sy=squatHip[1]-squatAnkle[1],sd=Math.hypot(sx,sy),
        so=Math.sqrt(Math.max(0,34*34-sd*sd/4)),
        squatKnee=[(squatHip[0]+squatAnkle[0])/2-sy/sd*so,(squatHip[1]+squatAnkle[1])/2+sx/sd*so],
        squatShoulder=point(squatHip,42,-86+29*phase),squatHead=point(squatShoulder,16,-86+29*phase),
        squatBar=point(squatShoulder,5,180),squatHand=point(squatBar,7,-20);
    const barbellHinge=romanian=>{
        // The conventional lift starts on the floor. The Romanian lift
        // starts upright and uses less knee flexion. Both keep a vertical
        // bar path and a fixed reach from shoulder to grip.
        const bend=romanian?phase:1-phase,foot=[95,150],
            knee=point(foot,34,-90+(romanian?-1:16)*bend),
            hip=point(knee,34,-90-(romanian?44:76)*bend),
            shoulder=point(hip,42,-86+(romanian?63:61)*bend),
            head=point(shoulder,17,-86+(romanian?63:61)*bend),
            grip=[105,shoulder[1]+Math.sqrt(50**2-(105-shoulder[0])**2)];
        return h('g',{'data-figure-barbell-hinge':model.motion},
            h('path',{'data-figure-lift-foot':true,d:path([89,150],foot,[119,150]),...limb}),
            h('path',{'data-figure-lift-shin':true,d:path(foot,knee),...limb}),
            h('path',{'data-figure-lift-thigh':true,d:path(knee,hip),...limb}),
            h('path',{'data-figure-lift-back':true,d:path(hip,shoulder),...limb}),
            h('circle',{cx:head[0],cy:head[1],r:10,fill:'none',stroke:'currentColor',strokeWidth:4}),
            h('path',{d:path(shoulder,grip),...limb,stroke:canvas,strokeWidth:10}),
            h('path',{'data-figure-lift-arm':true,d:path(shoulder,grip),...limb,strokeWidth:6,stroke:'var(--pi-color-active, currentColor)'}),
            plateEnd(grip));
    };
    const overheadPress=()=>{
        // Solve the elbow from two equal arm segments. The grip moves
        // back over the shoulder as it clears the head.
        const shoulder=[98,71],grip=[98+22*(1-phase**3),68-45*phase],
            dx=grip[0]-shoulder[0],dy=grip[1]-shoulder[1],distance=Math.hypot(dx,dy),
            offset=Math.sqrt(Math.max(0,24**2-distance**2/4))/distance,
            elbow=[shoulder[0]+dx/2-dy*offset,shoulder[1]+dy/2+dx*offset];
        return h('g',{'data-figure-overhead-press':true},
            h('path',{'data-figure-press-rack':true,d:'M146 32 V153 H160 M146 69 H135',stroke:'currentColor',strokeOpacity:.55,strokeWidth:3,fill:'none'}),
            h('path',{'data-figure-press-stance':true,d:path([118,150],[98,150],[98,125],[96,101],shoulder),...limb}),
            h('circle',{cx:92+6*phase**3,cy:56,r:9,fill:'none',stroke:'currentColor',strokeWidth:4}),
            h('path',{d:path(shoulder,elbow,grip),...limb,stroke:canvas,strokeWidth:10}),
            h('path',{'data-figure-press-upper':true,d:path(shoulder,elbow),...limb,strokeWidth:6}),
            h('path',{'data-figure-press-forearm':true,d:path(elbow,grip),...limb,strokeWidth:6,stroke:'var(--pi-color-active, currentColor)'}),
            plateEnd(grip));
    };
    return h('div',{'data-exercise-illustration':reference.id,className:'wpb-rewrite-exercise-illustration'},
        action(expanded?'Hide movement illustration':'View movement illustration',()=>{pause();setExpanded(v=>!v);setCycle(0);},false,'tonal',{'data-figure-toggle':true,'aria-expanded':expanded}),
        expanded&&h('div',{'data-figure-panel':true},
            h('p',{className:'wpb-rewrite-support'},model.description+' This illustration is a guide. Equipment, range of motion and technique vary.'),
            h('svg',{viewBox:'0 0 200 174',role:'img','aria-label':model.name+' schematic movement','data-figure-phase':phase.toFixed(3),'data-figure-equipment':model.equipment,'data-figure-motion':model.motion??'curl'},
                h('path',{d:'M20 156 H180',stroke:'currentColor',strokeOpacity:.35,strokeWidth:2}),
                model.motion==='conventional_deadlift'||model.motion==='rdl'?barbellHinge(model.motion==='rdl'):
                model.motion==='barbell_ohp'?overheadPress():
                model.motion==='incline_db_press'?h('g',{'data-figure-incline-dumbbell-press':true},
                    h('path',{'data-figure-incline-backrest':true,d:path(inclineSupportTop,inclineSupportEnd),stroke:'currentColor',strokeWidth:5,strokeLinecap:'round',fill:'none'}),
                    h('path',{'data-figure-incline-seat':true,d:path(inclineSupportEnd,[139,inclineSupportEnd[1]],[139,151],[151,151])+' '+path([87,100],[87,151],[73,151]),stroke:'currentColor',strokeWidth:4,strokeLinecap:'round',fill:'none'}),
                    h('circle',{cx:inclineHead[0],cy:inclineHead[1],r:10,fill:'none',stroke:'currentColor',strokeWidth:4}),
                    h('path',{'data-figure-incline-body':true,d:path(inclineShoulder,inclineHip,[145,117],[145,150],[158,150]),...limb}),
                    h('path',{'data-figure-incline-upper':true,d:path(inclineShoulder,inclineElbow),...limb}),
                    h('path',{'data-figure-incline-forearm':true,d:path(inclineElbow,inclineGrip),...limb,stroke:'var(--pi-color-active, #b6a8ef)'}),
                    dumbbell(inclineGrip)):
                benchPress?h('g',{'data-figure-barbell-bench':true},
                    h('path',{'data-figure-bench-rack':true,d:'M39 44 V152 H52 M39 64 H50',stroke:'currentColor',strokeOpacity:.65,strokeWidth:3,fill:'none'}),
                    h('path',{'data-figure-flat-bench':true,d:'M46 120 H140 M64 120 V152 M128 120 V152',stroke:'currentColor',strokeWidth:5,strokeLinecap:'round',fill:'none'}),
                    h('circle',{cx:58,cy:106,r:10,fill:'none',stroke:'currentColor',strokeWidth:4}),
                    h('path',{'data-figure-bench-body':true,d:path([70,111],benchShoulder,[80,111],[127,111],[145,130],[145,150],[158,150]),...limb}),
                    h('path',{'data-figure-bench-upper':true,d:path(benchShoulder,benchElbow),...limb}),
                    h('path',{'data-figure-bench-forearm':true,d:path(benchElbow,benchGrip),...limb,stroke:'var(--pi-color-active, #b6a8ef)'}),
                    plateEnd(benchGrip)):
                backSquat?h('g',{'data-figure-back-squat':true},
                    h('path',{'data-figure-squat-rack':true,d:'M48 23 V154 H65 M48 46 H61',stroke:'currentColor',strokeOpacity:.55,strokeWidth:3,fill:'none'}),
                    h('path',{'data-figure-squat-foot':true,d:path([104,150],squatAnkle,[130,150]),...limb}),
                    h('path',{'data-figure-squat-shin':true,d:path(squatAnkle,squatKnee),...limb}),
                    h('path',{'data-figure-squat-thigh':true,d:path(squatKnee,squatHip),...limb,stroke:'var(--pi-color-active, #b6a8ef)'}),
                    h('path',{'data-figure-squat-trunk':true,d:path(squatHip,squatShoulder),...limb}),
                    h('circle',{cx:squatHead[0],cy:squatHead[1],r:10,fill:'none',stroke:'currentColor',strokeWidth:4}),
                    h('path',{d:path(squatShoulder,point(squatShoulder,20,105),squatHand),...limb}),
                    plateEnd(squatBar)):
                pullup?h('g',{'data-figure-pullup':true},
                    h('path',{'data-figure-fixed-bar':true,d:'M25 28 H175',stroke:'currentColor',strokeWidth:6,strokeLinecap:'round'}),
                    h('circle',{cx:100,cy:pullHeadY,r:10,fill:'none',stroke:'currentColor',strokeWidth:4}),
                    h('path',{'data-figure-pull-torso':true,d:path([83,pullShoulderY],[117,pullShoulderY],[100,pullShoulderY],[100,pullShoulderY+31]),...limb}),
                    h('path',{d:path([100,pullShoulderY+31],[88,pullShoulderY+40],[87,pullShoulderY+50],[93,pullShoulderY+53])+' '+path([100,pullShoulderY+31],[112,pullShoulderY+40],[113,pullShoulderY+50],[119,pullShoulderY+53]),...limb}),
                    pullArm(-1),pullArm(1)):
                calfRaise?h('g',{'data-figure-calf-raise':true},
                    h('circle',{cx:calfHead[0],cy:calfHead[1],r:10,fill:'none',stroke:'currentColor',strokeWidth:4}),
                    h('path',{'data-figure-calf-body':true,d:path(calfShoulder,calfHip,calfKnee,calfAnkle),...limb}),
                    h('path',{'data-figure-calf-foot':true,d:path(calfAnkle,heel,toe),...limb,stroke:'var(--pi-color-active, #b6a8ef)'}),
                    h('circle',{'data-figure-fixed-toe':true,cx:toe[0],cy:toe[1],r:3,fill:'currentColor'}),
                    h('path',{d:path(calfShoulder,calfWrist),...limb}),dumbbell(calfWrist)):
                hinge?h('g',{'data-figure-hip-hinge':true},
                    h('path',{'data-figure-fixed-foot':true,d:path([96,150],ankle,[119,150]),...limb}),
                    h('path',{'data-figure-hinge-leg':true,d:path(ankle,knee,hip),...limb}),
                    h('path',{'data-figure-hinge-trunk':true,d:path(hip,shoulder),...limb}),
                    h('circle',{cx:head[0],cy:head[1],r:10,fill:'none',stroke:'currentColor',strokeWidth:4}),
                    h('path',{'data-figure-hinge-arm':true,d:path(shoulder,hingeWrist),...limb,stroke:'var(--pi-color-active, #b6a8ef)'}),
                    h('circle',{cx:hip[0],cy:hip[1],r:3.5,fill:'currentColor'}),dumbbell(hingeWrist)):
                floorPress?h('g',{'data-figure-floor-press':true},
                    h('circle',{cx:53,cy:141,r:10,fill:'none',stroke:'currentColor',strokeWidth:4}),
                    h('path',{'data-figure-floor-supported-body':true,d:path([67,145],[75,127],[75,145],[120,145],[144,111],[163,150],[176,150]),...limb}),
                    h('path',{'data-figure-press-upper-arm':true,d:path(pressShoulder,pressElbow),...limb}),
                    h('path',{'data-figure-press-forearm':true,d:path(pressElbow,pressWrist),...limb,stroke:'var(--pi-color-active, #b6a8ef)'}),
                    h('circle',{cx:pressShoulder[0],cy:pressShoulder[1],r:3.5,fill:'currentColor'}),
                    h('circle',{cx:pressElbow[0],cy:pressElbow[1],r:3.5,fill:'currentColor'}),dumbbell(pressWrist)):
                pushdown?h('g',{'data-figure-pushdown':true},
                    h('g',{'data-figure-cable':true,fill:'none',stroke:'currentColor',strokeWidth:2.5},
                        h('rect',{x:166,y:25,width:14,height:127,rx:3}),h('circle',{cx:166,cy:35,r:4}),
                        h('path',{'data-figure-cable-line':true,d:'M166 35 L'+pushHand.join(' '),strokeWidth:1.5})),
                    h('circle',{cx:95,cy:31,r:12,fill:'none',stroke:'currentColor',strokeWidth:4}),
                    h('path',{d:'M95 44 L92 95 L82 127 L82 152 H92 M92 95 L105 126 L105 152 H117',...limb}),
                    h('path',{'data-figure-fixed-upper-arm':true,d:'M98 55 L111 85',...limb}),
                    h('path',{'data-figure-moving-forearm':true,d:'M111 85 L'+pushHand.join(' '),...limb,stroke:'var(--pi-color-active, #b6a8ef)'}),
                    h('circle',{cx:111,cy:85,r:3.5,fill:'currentColor'}),
                    h('circle',{cx:pushHand[0],cy:pushHand[1],r:4,fill:'currentColor'}),
                    h('path',{d:'M'+(pushHand[0]-5)+' '+pushHand[1]+' h10',stroke:'currentColor',strokeWidth:4,strokeLinecap:'round'})):
                lateral?h('g',{'data-figure-lateral-raise':true},
                    h('circle',{cx:100,cy:31,r:12,fill:'none',stroke:'currentColor',strokeWidth:4}),
                    h('path',{d:'M85 56 H115 M100 44 V95 M100 95 L86 126 L86 152 H76 M100 95 L114 126 L114 152 H124',...limb}),
                    raiseArm(-1),raiseArm(1)):h('g',null,
                cable&&h('g',{'data-figure-cable':true,fill:'none',stroke:'currentColor',strokeWidth:2.5},
                    h('rect',{x:158,y:29,width:15,height:123,rx:3}),h('circle',{cx:158,cy:149,r:4}),h('path',{d:'M158 149 L'+hand[0]+' '+hand[1],strokeWidth:1.5})),
                h('circle',{cx:93,cy:31,r:12,fill:'none',stroke:'currentColor',strokeWidth:4}),
                h('path',{d:'M93 44 L92 95 L82 127 L82 152 M92 95 L105 126 L105 152 M82 152 H92 M105 152 H117',...limb}),
                h('path',{d:'M92 53 L105 95 L'+hand[0]+' '+hand[1],...limb,stroke:'var(--pi-color-active, #b6a8ef)'}),
                h('circle',{cx:105,cy:95,r:3.5,fill:'currentColor'}),
                h('circle',{cx:hand[0],cy:hand[1],r:4,fill:'currentColor'}),
                cable?h('path',{d:'M'+(hand[0]-5)+' '+hand[1]+' h10',stroke:'currentColor',strokeWidth:4,strokeLinecap:'round'}):
                    h('g',{'data-figure-dumbbell':true,stroke:'currentColor',strokeWidth:3,fill:'none'},h('path',{d:'M'+(hand[0]-10)+' '+hand[1]+' h20'}),h('rect',{x:hand[0]-13,y:hand[1]-7,width:6,height:14,rx:2}),h('rect',{x:hand[0]+7,y:hand[1]-7,width:6,height:14,rx:2})))),
            h('div',{className:'wpb-rewrite-figure-controls'},
                action('Start position',()=>{pause();setCycle(0);},false,'tonal',{'data-figure-start':true,'aria-pressed':!playing&&phase===0}),
                action('End position',()=>{pause();setCycle(.5);},false,'tonal',{'data-figure-end':true,'aria-pressed':!playing&&phase===1}),
                !reduced&&action(playing?'Pause animation':'Play animation',togglePlayback,false,'tonal',{'data-figure-play':true,'aria-pressed':playing})),
            reduced&&h('p',{role:'status','data-figure-reduced-motion':true},'Reduced motion is enabled. Use the start and end positions.')));
}
function ExerciseFormReference({exercise,busy}){
    const reference=exercise.custom?EXERCISES.find(e=>e.id===exercise.referenceId):exercise;
    if(!reference)return null;
    const illustrated=hasMovementFigure(exercise);
    const pinned=typeof reference.video==='string'&&/^https:\/\//i.test(reference.video);
    const href=pinned?reference.video:'https://www.youtube.com/results?search_query='+encodeURIComponent(reference.name+' proper form');
    return h('div',{'data-exercise-form-reference':reference.id},
        h('p',{className:'wpb-rewrite-support'},exercise.custom?'Reference movement only; your personal exercise may differ.':
            illustrated?'The illustration works offline. Form videos require internet access.':'Form videos open only when selected and require internet access.'),
        h(UiAction,{as:'a',variant:'tonal',href,target:'_blank',rel:'noopener noreferrer','data-exercise-form-link':pinned?'direct':'search',
            'aria-label':(pinned?'Watch ':'Find ')+reference.name+' form videos'},
            h(Play,{size:18,'aria-hidden':true}),pinned?'Watch form video':'Find form videos'),
        illustrated&&h(MovementFigure,{key:reference.id,reference}));
}
// The nested disclosure owns the lifetime of the form illustration.
// Closing it destroys playback state and stops animation, even if the
// surrounding workout information dialog stays open.
function WorkoutFormReference({exercise,busy}){
    const [open,setOpen]=useState(false);
    return h('details',{'data-workout-form-reference':exercise.id,onToggle:e=>{
        if(e.target===e.currentTarget)setOpen(e.currentTarget.open);
    }},h('summary',null,'Form reference'),
        open&&h(ExerciseFormReference,{key:exercise.id,exercise,busy}));
}
function RewriteExerciseLibrary({palette,onCalc,plan,personalDefinitions,performance,busy,onReadPerformance,goalLocked,goalReview,onReviewGoal,onAcceptGoal,onCancelGoal,favorites,favoriteReview,onReviewFavorite,onAcceptFavorite,onCancelFavorite,profileReviewBusy,requestedDetail,noteDashboard,onLoadNotes,onSaveNote,setups,setupReview,onReviewSetup,onAcceptSetup,onCancelSetup,registeredSetups=[],customDefinitionsPanel=null}){
    const [query,setQuery]=useState(''),[detail,setDetail]=useState(null),[part,setPart]=useState('all'),[equip,setEquip]=useState('all');
    const [filter,setFilter]=useState('all');
    useEffect(()=>{if(requestedDetail?.exerciseId)setDetail(requestedDetail.exerciseId);},[requestedDetail]);
    const exclusions=Array.isArray(plan?.preferences?.excludedExerciseIds)?plan.preferences.excludedExerciseIds:null;
    const libraryCatalog=useMemo(()=>{
        const entries=new Map((planCustomCatalog(plan,EXERCISES)??EXERCISES).map(e=>[e.id,e]));
        // Current definition names are for discovery; planned and executed
        // snapshots still own their original prescription and history.
        for(const d of personalDefinitions??[]){
            const base=EXERCISES.find(e=>e.id===d.baseExerciseId);
            if(base)entries.set(d.exerciseId,{...base,id:d.exerciseId,name:d.name,custom:true,
                archived:d.archived,referenceId:d.baseExerciseId,setupNotes:d.notes});
        }
        return [...entries.values()];
    },[plan?.customCatalogSnapshots,personalDefinitions]);
    const trained=new Set((performance?.scopes??[]).map(scope=>scope.exerciseId));
    const lastVerified=new Map();
    for(const s of performance?.scopes??[])if(Number.isSafeInteger(s.lastVerifiedAt)&&s.lastVerifiedAt>0)
        lastVerified.set(s.exerciseId,Math.max(lastVerified.get(s.exerciseId)??0,s.lastVerifiedAt));
    const dateLabel=at=>Number.isFinite(new Date(at).getTime())?new Date(at).toLocaleDateString():null;
    const planned=new Set((plan?.weeks??[]).filter(w=>w.status==='planned').flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))));
    const favoriteIds=new Set((favorites??[]).filter(x=>x.favorite).map(x=>x.exerciseId));
    const selectedFilter=filter==='favorites'&&!favorites||['verified','recent'].includes(filter)&&!performance||['included','excluded'].includes(filter)&&!exclusions||['planned','unplanned'].includes(filter)&&!plan?'all':filter;
    const searchRef=useRef(null),libraryRef=useRef(null),returnExerciseRef=useRef(null);
    // The detail replaces the catalog DOM. On explicit Back, restore the
    // actual exercise row after React commits the filtered list, rather than
    // leaving the reader at a lost scroll position or focusing the document.
    useLayoutEffect(()=>{
        if(detail!==null||returnExerciseRef.current===null)return;
        const id=returnExerciseRef.current;returnExerciseRef.current=null;
        const row=Array.from(libraryRef.current?.querySelectorAll('[data-exercise-id]')??[]).find(el=>el.dataset.exerciseId===id);
        const target=row??searchRef.current;
        if(target){target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});target.focus({preventScroll:true});}
    },[detail]);
    const parts=useMemo(()=>{
        const ids=new Set(EXERCISES.flatMap(libraryPrimary));
        if(EXERCISES.some(e=>libraryPrimary(e).length===0))ids.add('unclassified');
        return [...BUILDER_MUSCLES.filter(id=>ids.delete(id)),...Array.from(ids).sort()];
    },[]);
    const partLabels=useMemo(()=>Object.fromEntries(parts.map(id=>[id,label(id)])),[parts]);
    const equipment=useMemo(()=>Array.from(new Set(EXERCISES.flatMap(e=>e.equipment??[]))).filter(id=>id!=='bodyweight').sort().map(id=>({id,label:label(id)})),[]);
    const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list=libraryCatalog.filter(e=>(!e.archived||['archived_personal','verified','recent','planned'].includes(selectedFilter))&&(part==='all'||(part==='unclassified'?libraryPrimary(e).length===0:libraryPrimary(e).includes(part)))&&
        (equip==='all'||(equip==='bodyweight'?e.flags?.bodyweight===true:(e.equipment??[]).includes(equip)))&&
        (selectedFilter==='all'||selectedFilter==='favorites'&&favoriteIds.has(e.id)||selectedFilter==='personal'&&e.custom&&!e.archived||selectedFilter==='archived_personal'&&e.custom&&e.archived||selectedFilter==='verified'&&trained.has(e.id)||selectedFilter==='recent'&&lastVerified.has(e.id)||selectedFilter==='planned'&&planned.has(e.id)||selectedFilter==='unplanned'&&!planned.has(e.id)||
            selectedFilter==='illustrated'&&hasMovementFigure(e)||
            selectedFilter==='included'&&!exclusions.includes(e.id)||selectedFilter==='excluded'&&exclusions.includes(e.id))&&
        terms.every(t=>[e.name,e.id,...(e.equipment??[]),...Object.keys(e.muscles??{})].join(' ').toLowerCase().includes(t)))
        .map(e=>({id:e.id,name:e.name,part:part==='all'?(libraryPrimary(e)[0]??'unclassified'):part,
            type:e.flags?.compound===true?'compound':e.flags?.compound===false?'isolation':'',
            equip:e.equipment??[],custom:e.custom===true,
            ...(selectedFilter==='recent'?{lastVerifiedAt:lastVerified.get(e.id),lastVerifiedLabel:dateLabel(lastVerified.get(e.id))}:{})}))
        .sort((a,b)=>(selectedFilter==='recent'?b.lastVerifiedAt-a.lastVerifiedAt:parts.indexOf(a.part)-parts.indexOf(b.part))||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
    // Keep the authoring panel mounted while browsing detail, so unsaved local inputs
    // and native disclosure state are retained. Search leads the catalog; management
    // is a secondary task, not a gate in front of search.
    const renderLibrary=(filters,...results)=>h('section',{ref:libraryRef,className:filters?'wpb-library':undefined,'aria-label':filters?'Exercise catalog':undefined},
        h('div',{className:filters?'wpb-library-results':undefined},
            filters,
            h('div',{hidden:!filters,'data-library-custom-management':true},customDefinitionsPanel),
            ...results));
    if(detail){const e=libraryCatalog.find(x=>x.id===detail);if(e){
        const favorite=(favorites??[]).find(x=>x.exerciseId===detail),isFavorite=favorite?.favorite===true;
        const pendingFavorite=favoriteReview?.proposal.request.event.value.exerciseId===detail?favoriteReview:null;
        const scopes=performance?.scopes.filter(s=>s.exerciseId===detail)??[];
        const scopePeers=setupScopePeers(scopes,'equipmentLabels');
        const selected=performance?.selected?.exerciseId===detail?performance.selected:null;
        const plannedWeeks=(plan?.weeks??[]).filter(w=>w.status==='planned').map(w=>{
            const sessions=w.sessions.map(s=>({session:s,rows:s.exercises.filter(x=>x.exerciseId===detail)})).filter(s=>s.rows.length);
            return {week:w,sessions,sets:sessions.reduce((sum,s)=>sum+s.rows.reduce((n,x)=>n+x.sets,0),0)};
        }).filter(w=>w.sessions.length);
        const plannedSets=plannedWeeks.reduce((sum,w)=>sum+w.sets,0);
        const plannedSessions=plannedWeeks.reduce((sum,w)=>sum+w.sessions.length,0);
        const detailTasks=[['equipment','Equipment'],['notes','Notes & cues'],...(plan?[['program','Program use']]:[]),['history','History & goals']];
        const jumpDetail=key=>{
            const root=libraryRef.current?.querySelector('[data-library-exercise-detail]');
            const target=root?.querySelector('[data-exercise-detail-section="'+key+'"]');
            if(!target||busy||profileReviewBusy)return;
            const navigation=root.querySelector('[data-exercise-detail-navigation]');
            if(navigation)navigation.open=false;
            target.scrollIntoView({block:'start',behavior:'instant'});target.focus({preventScroll:true});
        };
        return renderLibrary(null,h('div',{'data-library-exercise-detail':detail},
            h(UiCard,{className:'wpb-rewrite-card','data-exercise-detail-section':'overview',tabIndex:-1,'aria-label':'Exercise overview'},
                action('Back to exercises',()=>{if(pendingFavorite)onCancelFavorite();returnExerciseRef.current=detail;setDetail(null);},busy,'text'),h('h2',null,e.name),
                favorites&&h('div',{'data-exercise-favorite':detail,'data-favorited':String(isFavorite)},
                    pendingFavorite?h('div',{'data-exercise-favorite-review':true},
                        h('p',null,(pendingFavorite.proposal.request.event.value.favorite?'Add ':'Remove ')+e.name+(pendingFavorite.proposal.request.event.value.favorite?' to favorites?':' from favorites?')+' Your program and workout history stay unchanged.'),
                        action('Confirm favorite change',onAcceptFavorite,busy||goalLocked,'primary'),action('Cancel favorite change',onCancelFavorite,busy,'text')):
                        action(isFavorite?'Remove from favorites':'Add to favorites',()=>onReviewFavorite({exerciseId:detail,favorite:!isFavorite},favorite?.eventId??null),busy||goalLocked||profileReviewBusy||(!isFavorite&&e.archived)||!onReviewFavorite,'tonal',{'aria-pressed':isFavorite,'data-review-exercise-favorite':true})),
                h('p',{className:'wpb-rewrite-support','data-exercise-detail-equipment':true},(e.equipment??[]).map(label).join(' · ')),
                h('details',{'data-exercise-detail-navigation':true,className:'wpb-rewrite-exercise-navigation'},
                    h(UiSummary,{variant:'disclosure'},'Jump to section'),
                    h('div',{className:'wpb-rewrite-exercise-tasks',role:'group','aria-label':'Exercise detail sections'},
                        detailTasks.map(([key,title])=>h(UiListItem,{key,headline:title,disabled:busy||profileReviewBusy,onClick:()=>jumpDetail(key),'data-exercise-detail-jump':key,trailing:h(ChevronRight,{size:18,'aria-hidden':true})})))),
                e.custom&&h('div',{'data-library-personal-detail':true},
                    h(UiTag,null,e.archived?'Archived personal exercise':'Personal exercise'),
                    e.referenceId&&h('p',null,'Reference movement: '+exerciseName(e.referenceId)),
                    e.setupNotes&&h('p',null,e.setupNotes),
                    h('p',{className:'wpb-rewrite-support'},e.archived?'Archived from new choices. Existing saved programs and verified history remain available.':'Discovery uses your current name. Existing workout snapshots retain their recorded names and prescriptions.')),
                exclusions?.includes(detail)&&h(UiTag,null,'Excluded by selected plan'),
                h('h3',null,'Muscles trained'),h('ul',{className:'wpb-rewrite-exercise-muscles'},Object.entries(e.muscles??{}).map(([id,m])=>h('li',{key:id,'data-library-muscle-role':m.role},h('span',null,label(id)),h('span',null,' · '+label(m.role))))),
                h('div',{className:'wpb-rewrite-exercise-form-section'},h('h3',null,'Technique'),h(ExerciseFormReference,{exercise:e,busy}))),
            section('Registered equipment and setup',h('div',{'data-library-registered-setups':detail},
                h('p',{className:'wpb-rewrite-support'},'These are your registered physical setups, not exercise recommendations. Each equipment and attachment combination keeps separate progression history.'),
                !registeredSetups.some(v=>v.exerciseId===detail)?h('p',null,'No active equipment setup registered for this exercise. Configure it in Gyms and equipment.'):
                    h(RegisteredSetupLibrary,{variants:registeredSetups.filter(v=>v.exerciseId===detail),exercise:e})),'equipment','exercise-detail'),
            h('div',{'data-exercise-detail-section':'notes',tabIndex:-1,'aria-label':'Exercise notes and cues'},h(ExerciseLibraryNotes,{key:detail,exerciseId:detail,dashboard:noteDashboard?.exerciseId===detail?noteDashboard:null,busy,locked:goalLocked||profileReviewBusy,onLoad:()=>onLoadNotes(detail),onSave:choices=>onSaveNote(detail,choices)}),
            setups&&h(ExerciseSetupEditor,{key:detail+':'+(setups.find(x=>x.exerciseId===detail)?.eventId??'new'),exerciseId:detail,saved:setups.find(x=>x.exerciseId===detail),archived:noteDashboard?.exerciseId===detail?noteDashboard.archived?.setup:null,
                busy,locked:goalLocked||!!(profileReviewBusy&&!setupReview),review:setupReview?.proposal.request.event.value.exerciseId===detail?setupReview:null,onReview:onReviewSetup,onAccept:onAcceptSetup,onCancel:onCancelSetup})),
            plan&&section('Upcoming program use',h('div',{'data-library-planned-usage':true},
                h('p',null,'Exact saved unissued workouts in the selected program; prescribed working sets, not logged actuals.'),
                h('dl',{className:'wpb-rewrite-review-metrics','data-library-planned-summary':true,
                    'data-planned-weeks':plannedWeeks.length,'data-planned-sessions':plannedSessions,'data-planned-sets':plannedSets},
                    h('div',null,h('dt',null,'Weeks'),h('dd',null,plannedWeeks.length)),
                    h('div',null,h('dt',null,'Sessions'),h('dd',null,plannedSessions)),
                    h('div',null,h('dt',null,'Working sets'),h('dd',null,plannedSets))),
                !plannedWeeks.length?h('p',null,'Not prescribed in the remaining unissued weeks.'):
                    plannedWeeks.map(({week:w,sessions,sets})=>
                        h('details',{key:w.id,'data-library-planned-week':w.id,'data-library-planned-week-sets':sets},
                            h('summary',null,'Week '+w.absoluteWeek+' · '+phaseTitle(w.phase)+' · '+sets+' sets'),
                            sessions.flatMap(({session:s,rows})=>rows.map(x=>
                                h('p',{key:s.dayId+':'+x.slotId},sessionName(s)+' · '+x.sets+' working sets'+(Array.isArray(x.prescription?.reps)?' · '+x.prescription.reps.join('–')+' reps':'')))))),
                action('View programmed exercises',()=>{setQuery('');setPart('all');setEquip('all');setFilter('planned');setDetail(null);},busy,'text',{'data-library-show-planned':true})),'program','exercise-detail'),
            h('div',{'data-exercise-detail-section':'history',tabIndex:-1,'aria-label':'Exercise history and goals'},
            section('Verified training history',h('div',{'data-library-performance':true},
                h('p',{className:'wpb-rewrite-support'},'Equipment and attachment histories remain separate. Archived reference records are not counted as verified performance.'),
                lastVerified.has(detail)&&h('p',{'data-library-latest-exposure':lastVerified.get(detail)},'Latest verified performance: '+(dateLabel(lastVerified.get(detail))??'Date unavailable')),
                !performance?action('Load verified exercise history',()=>onReadPerformance(null),busy||!onReadPerformance,'tonal'):
                !scopes.length?h('p',null,'No verified completed performance for this exercise.'):
                    h('label',null,'Exact equipment history',h(UiField,{as:'select',value:selected?.id??'',disabled:busy,
                        'data-library-performance-scope':true,onChange:event=>onReadPerformance(event.target.value||null)},
                        h('option',{value:''},'Choose gym, machine and attachment'),
                        scopes.map(s=>h('option',{key:s.id,value:s.id},setupScopeText(s,s.equipmentLabels,scopePeers)+' · '+s.unit)))),
                selected?.lastVerifiedAt&&h('p',{'data-library-scope-latest-exposure':selected.lastVerifiedAt},'Latest on this equipment: '+(dateLabel(selected.lastVerifiedAt)??'Date unavailable')),
                selected&&h('div',{'data-library-verified-records':true},
                    h('dl',{className:'wpb-rewrite-review-metrics'},Object.entries(performance.records).filter(([key])=>['heaviestLoad','estimated1RM','totalReps','workingSets'].includes(key)).map(([key,r])=>
                        h('div',{key},h('dt',null,recordMetric(key,selected.unit)),h('dd',null,recordValue(key,r.value,selected.unit))))),
                    h(StrengthEvidenceChart,{points:performance.strengthEvidence,unit:selected.unit}),
                    onReviewGoal&&h(ScopedExerciseGoal,{key:selected.id,scope:selected,goal:performance.exerciseGoal,record:performance.records.heaviestLoad,busy,locked:goalLocked||!!(profileReviewBusy&&!goalReview),
                        review:goalReview?.proposal.request.event.value.scope===selected.id?goalReview:null,onReview:onReviewGoal,onAccept:onAcceptGoal,onCancel:onCancelGoal})))),
            performance?.legacyGoalIssue&&h('p',{'data-archived-goal-issue':true},'Archived goal data requires review; the original archive remains intact.'),
            performance?.legacyGoals?.filter(g=>g.exerciseId===detail).map(g=>section('Archived exercise goal',h('div',{key:g.exerciseId,'data-archived-exercise-goal':g.exerciseId},
                h('p',null,g.targetLoad===null?'Original goal requires review.':g.targetLoad+' '+(g.unit??'(unit unconfirmed)')),
                h('p',null,'Original exercise-level goal. No equipment or attachment was recorded; it is not a verified lift or an active scoped goal.'),
                selected&&performance.legacyGoalCopy?.scope===selected.id&&!goalLocked&&!profileReviewBusy&&onReviewGoal?
                    action('Review copying archived goal to this equipment',()=>onReviewGoal(performance.legacyGoalCopy,null),busy||!!goalReview,'tonal',{'data-copy-archived-goal':true}):
                    h('p',null,selected?'Copy unavailable for this scope or an existing goal. You may review a new goal separately.':'Choose a verified equipment history below to review a goal copy.'))))),
            action('Back to exercise overview',()=>jumpDetail('overview'),busy||profileReviewBusy,'text',{'data-exercise-detail-overview-return':true})));
    }}
    const reset=()=>{setQuery('');setPart('all');setEquip('all');setFilter('all');};
    return renderLibrary(
            h(OriginalLibraryFilters,{query,setQuery,part,setPart,equip,setEquip,searchRef,catalogCount:libraryCatalog.filter(e=>!e.archived).length,parts,partLabels,equipment}),
            h('div',{'data-library-saved-filters':true},
                h('label',null,'Exercise list',h(UiField,{as:'select',value:selectedFilter,disabled:busy,onChange:e=>setFilter(e.target.value)},
                    h('option',{value:'all'},'All exercises'),
                    h('option',{value:'illustrated'},'With offline illustrations'),
                    favorites&&h('option',{value:'favorites'},'Favorites'),
                    h('option',{value:'personal'},'Personal exercises'),
                    h('option',{value:'archived_personal'},'Archived personal exercises'),
                    plan&&h('option',{value:'planned'},'In remaining unissued weeks'),
                    plan&&h('option',{value:'unplanned'},'Not in remaining unissued weeks'),
                    exclusions&&h('option',{value:'included'},'Not excluded by selected plan'),
                    exclusions&&h('option',{value:'excluded'},'Excluded by selected plan'),
                    performance&&h('option',{value:'verified'},'With verified training history'),
                    performance&&h('option',{value:'recent'},'Recently trained (verified)'))),
                selectedFilter==='illustrated'&&h('p',{className:'wpb-rewrite-support'},'Open an exercise and choose “View movement illustration” to see each position or play the movement offline.'),
                selectedFilter==='favorites'&&h('p',{className:'wpb-rewrite-support'},'Your saved active favorites. Archived personal exercises remain in their archived list.'),
                selectedFilter==='recent'&&h('p',{className:'wpb-rewrite-support'},'Latest eligible performed working sets in replayed completed workouts, newest first. Archived records and skipped or ineligible sets are excluded.'),
                !performance&&onReadPerformance&&action('Load verified exercise history',()=>onReadPerformance(null),busy,'text'),
                h('details',{className:'wpb-rewrite-library-filter-help'},h(UiSummary,{variant:'disclosure'},'About exercise filters'),
                    h('p',{className:'wpb-rewrite-support'},'Exclusions apply only to the selected plan. History and exercise goals use exact verified equipment scopes.'))),
            !query&&part==='all'&&equip==='all'&&selectedFilter==='all'&&onCalc&&h(OriginalLibraryTools,{onCalc}),
            h('div',{className:'wpb-rewrite-library-result-bar'},
                h('p',{className:'wpb-library-result-count',role:'status'},list.length+' exercises'),
                (!!query||part!=='all'||equip!=='all'||selectedFilter!=='all')&&
                    action('Clear all filters',reset,busy,'text',{'data-library-clear-filters':true})),
            list.length?h(OriginalLibraryRows,{list,grouped:selectedFilter!=='recent',partLabels,equipment,palette,banned:exclusions,onOpen:setDetail,detailId:detail}):
                h(OriginalLibraryEmpty,{palette,onClear:reset}));
}
// The original calculator presentation consumes an explicit read-only saved gym
// projection. No default physical bar weight, unit conversion or assumed plates.
function RewriteCalculator({dashboard,tab,onClose,contextRow=null,initialDraftLoad=null,contextInventory=null}){
    const gyms=dashboard.registry.gyms.filter(g=>g.active);
    const initial=contextRow?gyms.find(g=>g.id===contextRow.identity.gymId):gyms.find(g=>g.id===dashboard.registry.defaultGymId)??gyms[0];
    const variant=contextRow?initial?.movements.find(m=>m.exerciseId===contextRow.identity.exerciseId)?.variants.find(v=>v.active&&v.id===contextRow.identity.equipmentInstanceId&&v.attachments.includes(contextRow.identity.attachmentId)):null;
    // Contextual plate preview uses the exact same read-only inventory as
    // the active set strip. Never substitute a different current gym stock.
    const confirmed=g=>contextRow?
        g?.id===contextRow.identity.gymId&&contextInventory?.unit===contextRow.target.unit&&['barbell','smith'].includes(contextInventory.kind)?
            [{id:variant?.stockId??'workout-verified-stock',label:variant?.label??'Verified workout bar',inventory:contextInventory}]:[]:
        (g?.stocks??[]).filter(s=>['barbell','smith'].includes(s.inventory.kind));
    const [gymId,setGymId]=useState(initial?.id??'');
    const [unit,setUnit]=useState(contextRow?.target.unit??confirmed(initial)[0]?.inventory.unit??'lb');
    const gym=gyms.find(g=>g.id===gymId),stocks=confirmed(gym).filter(s=>s.inventory.unit===unit);
    const tools={
        bars:stocks.map(s=>({id:s.id,label:s.label,barWeight:s.inventory.barWeight})),
        preview:(raw,id)=>{
            const parsed=readLoadingNumber(raw,{max:5000});
            if(parsed.status!=='valid')return parsed;
            const stock=stocks.find(s=>s.id===id);
            if(!stock)return {status:'unavailable',plates:[]};
            const review=reviewPlateLoading(stock.inventory,parsed.value);
            if(review.status!=='plate_loading_review')return {status:'invalid',plates:[]};
            const lower=review.atOrBelow,plates=lower?lower.perSide.flatMap(p=>Array(p.count).fill(p.weight)):[];
            return {status:!lower?'below_bar':review.exact?'exact':plates.length?'closest':'no_plates',
                barW:review.barWeight,achievable:lower?.total??review.barWeight,plates,
                nextAbove:review.nextAbove?.total??null};
        }
    };
    // The selected task owns its context: estimation needs a unit, not a gym.
    // Keep the exact selected physical gym/bar when returning to plate loading.
    const contextForTab=activeTab=>h('div',{'data-calculator-task-context':activeTab},
        h('div',{className:'wpb-calculator-fields'},
            activeTab==='plates'&&h('label',null,'Saved gym',h(UiField,{as:'select','aria-label':'Calculator gym',value:gymId,disabled:!!contextRow,onChange:e=>setGymId(e.target.value)},
                !gyms.length&&h('option',{value:''},'No saved gym'),gyms.map(g=>h('option',{key:g.id,value:g.id},g.label)))),
            h('label',null,'Unit',h(UiField,{as:'select','aria-label':'Calculator unit',value:unit,disabled:!!contextRow,onChange:e=>setUnit(e.target.value)},
                h('option',{value:'lb'},'lb'),h('option',{value:'kg'},'kg')))),
        activeTab==='plates'&&contextRow&&h('p',{className:'wpb-rewrite-support'},'Issued target for '+exerciseName(contextRow.identity.exerciseId)+' · '+contextRow.target.load+' '+contextRow.target.unit+'. Only the verified workout physical bar may be used.'),
        activeTab==='orm'&&h('p',{className:'wpb-rewrite-support'},'Estimate from a completed set. Gym inventory is only needed for plate loading.'));
    const selectNumericInput=e=>{if(!e.currentTarget.disabled&&!e.currentTarget.readOnly)e.currentTarget.select();};
    return h(PlateCalcSheet,{unit,tools,contextForTab,initialTab:tab,initialBar:variant?.stockId,initialWeight:initialDraftLoad??contextRow?.target.load,onClose,selectNumericInput});
}

// Unpairing a planned workout uses the same revision-bound review as
// the Program editor. The short action never edits or removes exercises.
function PlannedPairActions({session,plan,weekId,busy,editable,onReview}){
    if(!session?.executionGroups?.length)return null;
    return h('section',{className:'wpb-rewrite-planned-pairs','aria-label':'Exercise pairs','data-planned-pairs':session.dayId},
        h('h3',{className:'wpb-rewrite-pairs-heading'},'Exercise pairs'),session.executionGroups.map(g=>{
        const names=g.optionIds.map(id=>{
            const e=session.exercises.find(x=>x.slotId===id);
            return e?planExerciseName(plan,e.exerciseId):label(id);
        });
        return h('div',{key:g.id,className:'wpb-rewrite-planned-pair-row','data-planned-pair':g.id},
            h('div',{className:'wpb-rewrite-planned-pair-copy'},
                h('span',{className:'wpb-rewrite-pair-kind'},g.kind==='ordered_sequence'?'Sequential pair':'Superset'),
                h('p',null,names.join(g.kind==='ordered_sequence'?' → ':' + '))),
            editable&&action('Unpair exercises',()=>onReview({kind:'edit_exercise_pair',pairEdit:{action:'remove',weekId,scope:'week',dayId:session.dayId,groupId:g.id}}),
                busy,'text',{'aria-label':'Unpair exercises: '+names.join(' and '),'data-unpair-workout':g.id}));
    }));
}
// Comparison uses the controller's recomputed executable and replayed rows.
// Regional back estimates are not extra direct sets, and unobserved weeks
// are not plotted as zero. The metric selector keeps long cycles compact.
function MuscleVolumeComparison({comparison}){
    const [muscle,setMuscle]=useState('lats'),[blockId,setBlockId]=useState(null);
    const keys=[...new Set(comparison.blocks.flatMap(b=>Object.keys(b.plannedAverageMilliSets??{}).filter(k=>k.startsWith('direct.')).map(k=>k.slice(7))))];
    const selected=keys.includes(muscle)?muscle:keys[0];
    const selectedBlock=comparison.blocks.find(b=>b.blockId===blockId)??comparison.blocks[0];
    const blockTitle=b=>{
        const weeks=comparison.weeks.filter(w=>w.blockId===b.blockId);
        return phaseTitle(b.phase)+(weeks.length?' · W'+weeks[0].absoluteWeek+'–'+weeks.at(-1).absoluteWeek:'');
    };
    const value=n=>Number.isFinite(n)?(n/1000).toLocaleString(undefined,{maximumFractionDigits:2}):'—';
    const row=(key,title,planned,observed,muscleId=selected)=>{
        const direct='direct.'+muscleId,credited=(['lats','upper_back'].includes(muscleId)?'region.':'fractional.')+muscleId;
        return h('tr',{key,'data-volume-row':key},
            h('th',{scope:'row'},title),
            h('td',{'data-dose-direct':planned[direct]??null},value(planned[direct])),
            h('td',{'data-dose-credited':planned[credited]??null},value(planned[credited])),
            h('td',{'data-dose-observed':observed?.[direct]??null},value(observed?.[direct])),
            h('td',{'data-dose-observed-credited':observed?.[credited]??null},value(observed?.[credited])));
    };
    const head=title=>h('thead',null,h('tr',null,
        h('th',{scope:'col'},title),h('th',{scope:'col'},'Plan direct'),
        h('th',{scope:'col'},'Plan credited'),h('th',{scope:'col'},'Actual direct'),
        h('th',{scope:'col'},'Actual credited')));
    if(!selected||!selectedBlock)return null;
    const directKey='direct.'+selected;
    const directSeries=comparison.blocks.map(b=>({id:b.blockId,title:blockTitle(b),
        planned:b.plannedAverageMilliSets?.[directKey],actual:b.observedAverageMilliSets?.[directKey]}));
    const maximum=Math.max(1,...directSeries.flatMap(b=>[b.planned,b.actual]).filter(Number.isFinite));
    const directBar=(name,n,kind)=>h('div',{className:'wpb-rewrite-dose-bar-row','data-dose-series':kind,'data-dose-value':Number.isFinite(n)?n:undefined},
        h('span',null,name),h('strong',null,Number.isFinite(n)?value(n):'Not available'),
        Number.isFinite(n)&&h('span',{className:'wpb-rewrite-dose-track','aria-hidden':true},
            h('span',{style:{width:Math.max(0,Math.min(100,n/maximum*100))+'%'}})));
    return h('div',{'data-muscle-volume-comparison':true,className:'wpb-rewrite-muscle-comparison'},
        h('h3',null,'Muscle volume'),
        h('label',null,'Muscle',h(UiField,{as:'select',value:selected,onChange:e=>setMuscle(e.target.value)},
            keys.map(m=>h('option',{key:m,value:m},label(m))))),
        h('section',{className:'wpb-rewrite-dose-chart','data-direct-volume-chart':selected,'aria-label':'Direct working sets per week by block'},
            h('h4',null,'Direct sets per week'),
            h('p',{className:'wpb-rewrite-support'},'Planned versus completed, verified training. All bars share the same scale.'),
            directSeries.map(b=>h('div',{key:b.id,className:'wpb-rewrite-dose-block','data-direct-volume-block':b.id},
                h('h5',null,b.title),directBar('Planned',b.planned,'planned'),directBar('Actual',b.actual,'actual')))),
        h('details',null,h(UiSummary,{variant:'disclosure'},'Exact direct and credited averages'),
            h('p',{className:'wpb-rewrite-support'},'Direct sets are full-credit work. Credited sets include estimated fractional contributions; do not add them to direct sets. Actuals are shown only for complete verified weeks. A dash means unavailable, not zero.'),
            h('table',{'data-muscle-block-volume':true},head('Block avg.'),
                h('tbody',null,comparison.blocks.map(b=>row(b.blockId,blockTitle(b),b.plannedAverageMilliSets,b.observedAverageMilliSets))))),
        h('details',null,h(UiSummary,{variant:'disclosure'},'Weekly muscle volume'),
            h('table',{'data-muscle-week-volume':true},head('Week'),
                h('tbody',null,comparison.weeks.map(w=>row(w.weekId,'Week '+w.absoluteWeek,w.planned.milliSets,
                    w.observed?.completeWeek?w.observed.milliSets:null))))),
        h('details',{'data-all-muscle-comparison':true},
            h(UiSummary,{variant:'disclosure'},'All muscles in a block'),
            h('label',null,'Reviewed block',h(UiField,{as:'select',value:selectedBlock.blockId,'data-all-muscle-block':true,onChange:e=>setBlockId(e.target.value)},
                comparison.blocks.map(b=>h('option',{key:b.blockId,value:b.blockId},blockTitle(b))))),
            h('p',{'data-all-muscle-coverage':selectedBlock.completedObservedWeeks},selectedBlock.completedObservedWeeks+' of '+selectedBlock.weekCount+' complete verified weeks. Values are weekly averages.'),
            h('table',{'data-all-muscle-volume':selectedBlock.blockId},head('Muscle'),
                h('tbody',null,keys.map(id=>row(id,label(id),selectedBlock.plannedAverageMilliSets,selectedBlock.observedAverageMilliSets,id))))));
}
// Static miniature of the actual candidate palette. All swatches use the same
// role projection as applyPresentationTheme; no invented colors or preference writes.
function AppearancePalettePreview({theme}){
    const roles=m3eColorRoles(theme.palette,theme.base);
    return h('span',{className:'wpb-rewrite-palette-preview','aria-hidden':true,
        style:{backgroundColor:roles.surface,color:roles['on-surface']},'data-palette-preview':theme.base},
        h('span',{className:'wpb-rewrite-palette-appbar'},h('span',{className:'wpb-rewrite-palette-line'}),h('span',{className:'wpb-rewrite-palette-dot'})),
        h('span',{className:'wpb-rewrite-palette-surface',style:{backgroundColor:roles['surface-container-high'],color:roles['on-surface-container-high']}},
            h('span',{className:'wpb-rewrite-palette-line'}),h('span',{className:'wpb-rewrite-palette-line wpb-rewrite-palette-short'})),
        h('span',{className:'wpb-rewrite-palette-action',style:{backgroundColor:roles.primary,color:roles['on-primary']}},'Aa'));
}
function AppearanceSettings({onThemeChange}){
    const [selected,setSelected]=useState(()=>readPresentationTheme()),[notice,setNotice]=useState('');
    return h('section',{className:'wpb-rewrite-appearance-page','aria-label':'Appearance'},h('div',{'data-rewrite-appearance':true},
        h('div',{className:'wpb-rewrite-setting-summary'},h('strong',null,'Current appearance'),
            h('span',{'data-current-appearance':selected},THEMES[selected]?.name??'Device palette')),
        h('p',{className:'wpb-rewrite-support'},'Choose a palette to apply it on this device. Your training data stays unchanged.'),
        // B1114: device-only screen design choice; reloads into the new screens.
        !uiNextEnabled()&&h('div',{className:'wpb-rewrite-setting-summary','data-ui-choice':'classic'},h('strong',null,'Screen design'),
            h('span',null,'Classic screens'),
            h(UiAction,{variant:'tonal','data-ui-next-enable':true,onClick:()=>setUiNextEnabled(true)},'Use the new design')),
        ...['dark','light'].map(base=>h('div',{key:base},h(UiSectionTitle,{as:'h3'},base==='dark'?'Dark themes':'Light themes'),
            h('div',{className:'wpb-rewrite-theme-grid',role:'group','aria-label':base==='dark'?'Dark themes':'Light themes'},
                Object.entries(THEMES).filter(([,t])=>t.base===base).map(([id,t])=>
                    h(UiChoice,{key:id,selected:selected===id,'data-rewrite-theme-option':id,'aria-label':t.name,onClick:()=>{
                        const result=applyPresentationTheme(id);setSelected(result.id);onThemeChange?.(result.id);
                        setNotice(result.persisted?'Appearance saved.':'Appearance changed for this session; device storage unavailable.');
                    }},h(AppearancePalettePreview,{theme:t}),
                        h('span',{className:'wpb-rewrite-palette-name'},t.name,
                            selected===id&&h(Check,{size:18,'aria-hidden':true,'data-palette-selected':true}))))))),
        notice&&h('p',{role:'status'},notice)));
}
// Display projections only. The saved week owns the prescribed dose;
// the issuance review owns the actual load decision, not a UI estimate.
function GamePlan({view}){
    const next=view.nextSession,active=view.activeWorkout;
    if(!next)return null;
    const exercises=next.session.exercises,working=active?active.rows.filter(r=>r.kind==='working'):null;
    const sets=working?working.filter(r=>r.omissionReason!=='TIME_LIMIT').length:exercises.reduce((n,e)=>n+e.sets,0);
    const week=view.plan.weeks.find(w=>w.id===next.weekId);
    const estimate=week?.audit?.days?.find(d=>d.dayId===next.session.dayId)?.seconds;
    return section("Today's Game Plan",h('div',{className:'wpb-rewrite-game-plan','data-game-plan':true},
        h('p',null,phaseTitle(next.phase)+' · '+(next.session.intent?sessionIntentName(next.session.intent):label(next.session.dayId))+' · Week '+next.absoluteWeek),
        h('p',{className:'wpb-rewrite-support'},phasePurpose(next.phase)),
        h('p',{className:'wpb-rewrite-game-plan-dose','data-game-plan-working-sets':sets},sets+' working sets · '+exercises.length+' prescribed exercises'),
        !active&&Number.isFinite(estimate)&&h('p',null,'Planned estimate: '+Math.ceil(estimate/60)+' min; actual duration varies with setup and rest.'),
        active&&h('p',null,working.filter(r=>r.status==='performed').length+' working sets completed · '+working.filter(r=>r.status==='pending').length+' pending'),
        h('p',null,view.calendar.mode==='strict'?'Scheduled training':'Flexible scheduling · next session in plan order'),
        view.calendar.recoveryAdvisory&&h('p',{role:'status'},'Short recovery interval since your previous session. Review your readiness before starting.'),
        !active&&!view.canStart&&h('p',null,'This session is not eligible to start today.'),
        h('details',null,h(UiSummary,{variant:'disclosure'},'Why this session?'),
            h('ul',null,exercises.map(e=>h('li',{key:e.slotId},planExerciseName(view.plan,e.exerciseId)+' · '+e.sets+' sets · '+(e.prescription?.reps?.join('–')??'Reviewed')+' reps',
                h('p',{className:'wpb-rewrite-support'},e.prescription?.role?label(e.prescription.role):'Saved prescription',
                    e.prescription?.rir!==undefined?' · '+e.prescription.rir+' RIR':'',
                    e.prescription?.restSeconds!==undefined?' · '+e.prescription.restSeconds+'s rest':'')))))));
}
// Always show the archived source contract before the Start action.
 // A collapsed generic explanation is insufficient for a calibration or
 // out-of-catalog prescription. The receipt remains the single authority.
export function LegacyAdvancedReviewNotice({exercise}){
    const r=exercise.legacyAdvancedIssuance,c=r?.context;
    if(!c)return null;
    const sourceRange=c.reps.join('–'),effort=c.rirRange.join('–');
    const title=c.method==='wave'?'Saved rep wave':c.method==='e1rm'?'Saved estimated-1RM progression':label(c.method)+' progression';
    const decision={
        LEGACY_ADVANCED_EXPLICIT_CALIBRATION:'Starting calibration · explicitly reviewed load; no comparable history is being inferred.',
        LEGACY_ADVANCED_HOLD_VERIFIED_LOAD:'Hold the last verified comparable load.',
        LEGACY_ADVANCED_CLOCK_INTERRUPTED_HOLD:'Keep the last verified load because the rest clock was interrupted during this exercise.',
        LEGACY_ADVANCED_CHANGED_REST_HOLD:'Keep the last verified load while adapting to the new prescribed rest time.',
        LEGACY_REP_WAVE_EARNED_INCREMENT:'Reviewed increment supported by full comparable rep-wave exposure.',
        LEGACY_E1RM_EARNED_INCREMENT:'Reviewed increment supported by full comparable effort and capacity evidence.'
    }[r.reason]??label(r.reason);
    return h('div',{'data-legacy-advanced-review':exercise.identity.slotId,className:'wpb-rewrite-support'},
        h('h4',null,EXERCISES.find(e=>e.id===exercise.identity.exerciseId)?.name??label(exercise.identity.exerciseId)),
        h('p',null,title+' · '+c.sets+' sets · saved '+sourceRange+' reps · '+effort+' RIR · '+c.restSeconds+'s rest'),
        h('p',{'data-advanced-review-decision':r.reason},decision),
        h('p',null,'Issued working target: '+target(r.targets[0])+' per set. Loading basis: '+label(c.loadingConvention)+'.'),
        c.rangeException&&h('p',{'data-advanced-range-warning':true},'Archived range '+sourceRange+' differs from the catalog range '+c.rangeException.catalogRange.join('–')+'. This reviewed exception does not authorize an automatic load increase.'),
        c.method==='wave'&&h('p',null,'The saved rep bands are retained; this is not a percentage-based wave.'),
        r.referenceId&&h('p',null,'Based on a replay-verified exposure, not a reconstructed strength estimate.'),
        h('p',null,'Starting the reviewed workout confirms these exact issued targets. The saved program is not changed.'));
}
function PrescriptionExplanation({exercise,review,rows=[],className,showExerciseName=false}){
    const working=rows.filter(r=>r.kind==='working'&&r.omissionReason!=='TIME_LIMIT');
    const method=exercise.legacyAdvancedIssuance?.context.method??exercise.progressionContext?.method;
    const exerciseName=exercise.customCatalog?.entry.name??EXERCISES.find(e=>e.id===exercise.identity.exerciseId)?.name??label(exercise.identity.exerciseId);
    // Preserve the engine's reason and compare only replay-verified
    // prior positions with the exact issued positions. A conservative
    // boundary can hold or lower load; never describe a reduction as a hold.
    const boundaryReductions=review?.reason==='CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD'?working.flatMap(r=>{
        const prior=review.performanceReference?.actualSets?.find(p=>p.position===r.position),next=r.issuedTarget;
        return prior&&next&&review.performanceReference.unit===next.unit&&next.load<prior.load?
            [{position:r.position,from:prior.load,to:next.load,unit:next.unit}]:[];
    }):[];
    const decisionText={PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD:'Keep the verified weight; follow the new prescription.',
        CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD:boundaryReductions.length?
            'The prescription changed. A lower registered load fits the reviewed capacity and new set targets.':
            'The set or rep prescription changed. Follow the reviewed weights and new targets.',
        POSITIONAL_DOUBLE_PROGRESSION:'Review progression for each working set.',
        HOLD_VERIFIED_LOAD:'Keep the verified weight.',
        E1RM_TIME_LIMITED_HOLD:'Keep the verified working weight after a shortened workout. No new estimated-strength increase was earned.',
        TOP_BACKOFF_INCOMPLETE_HOLD:'Some back-off sets were skipped or done at another weight last time. Repeat the verified top set with planned back-offs; no increase this time.',
        TOP_BACKOFF_TIME_LIMITED_HOLD:'Keep the verified top set and back-off weights after a shortened workout. No new intensity increase was earned.',
        HOLD_REVIEWED_REP_BRIDGE:'Repeat the reviewed flexible rep target. The previous effort or set results did not support another progression step yet.',
        SHORT_EXPOSURE_CHANGED_CONTEXT_HOLD:'The plan changed after a shortened workout. Keep the verified weight and follow the new reviewed set and rep targets; no increase was earned.',
        HOLD_AFTER_TIME_LIMITED_EXPOSURE:'Keep the verified load and reviewed targets after a shortened workout. No increment has been earned.',
        AVAILABLE_INCREMENT_TOO_LARGE:'The next registered load is too large an increase. Keep the verified load and follow the reviewed rep targets.',
        LADDER_REPEAT_RUNG:'Repeat the verified bodyweight rep target before advancing.',
        EQUIPMENT_MAXIMUM_REACHED:'No heavier registered weight; keep the verified weight.',
        EXPLICIT_CALIBRATION:'Use the explicitly reviewed starting weight.',
        FIRST_EXPOSURE_LOAD_UNSET:'Enter the actual weight while training. Your first logged working sets establish the starting point.',
        FIRST_STRENGTH_DISCOVERY:'Choose the working weight during training. If you complete a suitable top set, the remaining back-off weight suggestions use that actual set.',
        FIRST_EXPOSURE_CONSERVATIVE_BASELINE:'Use the conservative weight based on your actual first-session sets. No increase was earned from omitted sets.',
        UNCONFIGURED_MANUAL_LOAD:'Enter the actual weight during training. No equipment availability or automatic weight increase is assumed.',
        BODYWEIGHT_LADDER_COMPLETE:'The verified bodyweight rep ladder is complete. Review the next rep target; no added weight is assumed.',
        ALL_SETS_EARNED_NEXT_INCREMENT:'All sets earned the next available weight.',
        LINEAR_COMPLETE_EXPOSURE:'Completed work earned the next available weight.'};
    return h('details',{'data-prescription-explanation':exercise.identity.slotId,className},
        h(UiSummary,{variant:review||showExerciseName?'disclosure':undefined,...(showExerciseName?{style:{minHeight:'var(--pi-m3-touch-min, 48px)',boxSizing:'border-box',alignContent:'center'},'data-scheduled-exercise-label':exercise.identity.exerciseId}:{})},review||showExerciseName?exerciseName:'Why these targets?'),
        h('p',null,working.length+' working '+(working.length===1?'set':'sets')+' · '+label(exercise.role??'saved prescription')),
        review&&h('p',{'data-issuance-reason':review.reason},'Load decision: '+(decisionText[review.reason]??label(review.reason))),
        review?.nativeHardMissReduction&&h('p',{'data-native-hard-miss-reduction':true,className:'wpb-rewrite-support'},
            'The previous working sets fell below the rep target at the recorded effort. Your reviewed block now calls for '+
            review.nativeHardMissReduction.nextSets+' instead of '+review.nativeHardMissReduction.previousSets+
            ' working sets. Use the lower registered weights shown below; no increase was earned.'),
        boundaryReductions.length>0&&h('ul',{'data-boundary-reduced-load':true,className:'wpb-rewrite-support'},
            boundaryReductions.map(d=>h('li',{key:d.position,'data-boundary-reduced-position':d.position},
                'Set '+d.position+' · '+d.from+' → '+d.to+' '+d.unit))),
        review?.referenceId&&h('p',null,'The review references a recorded performance exposure.'),
        review?.intensityHold&&h('p',{'data-phase-intensity-hold':review.intensityHold,className:'wpb-rewrite-support'},
            ({CLOCK_INTERRUPTED_EXPOSURE:'The previous lift included a timer recovery between sets.',
                TIME_LIMITED_SESSION:'The previous workout was shortened.',
                TEMPORARY_EXPOSURE:'The previous workout used a temporary adjustment.'}[review.intensityHold]??'The previous exposure was not comparable.')+
            ' Keep the reviewed conservative weight for the new phase; no intensity increase was earned.'),
        review?.shortBridgeReference&&h('section',{'data-short-bridge-reference':true,className:'wpb-rewrite-support'},
            h('p',null,'Previous shortened workout: '+review.shortBridgeReference.observedPositions.length+' completed working sets · '+review.shortBridgeReference.omittedPositions.length+' omitted.'),
            h('p',null,'Keep the reviewed flexible rep targets for sets '+review.shortBridgeReference.heldBridgePositions.join(', ')+'. Omitted sets are not counted as completed work.')),
        review?.shortOmissionReference&&h('p',{'data-short-omission-reference':true,className:'wpb-rewrite-support'},
            'Previous shortened workout: '+review.shortOmissionReference.observedPositions.length+' completed working sets · '+review.shortOmissionReference.omittedPositions.length+' omitted. '+
            (review.reason==='SHORT_EXPOSURE_CHANGED_CONTEXT_HOLD'?'The new prescription uses verified capacity only. Omitted sets are not counted as completed work.':'Restore the reviewed targets for the omitted sets; they were not completed work.')),
        review?.fixedStockReference&&h('section',{'data-fixed-stock-reference':true,className:'wpb-rewrite-support'},
            h('p',null,'Single registered weight: '+review.fixedStockReference.load+' '+review.fixedStockReference.unit+'. No heavier or lighter registered option.'),
            h('p',{'data-fixed-stock-effort':true},'Previous prescription: '+review.fixedStockReference.previousContext.reps.join('–')+' reps · '+review.fixedStockReference.previousContext.rir+' RIR. Current: '+review.fixedStockReference.currentContext.reps.join('–')+' reps · '+review.fixedStockReference.currentContext.rir+' RIR.'),
            review.reason==='PRESCRIPTION_CHANGE_HOLD_VERIFIED_LOAD'&&h('p',null,'The weekly prescription changed. Retain the verified weight and use the new rep and effort targets.'),
            h('ul',null,review.fixedStockReference.actualSets.map(s=>h('li',{key:s.position,'data-fixed-stock-actual-position':s.position},
                'Set '+s.position+' · Previous actual: '+s.load+' '+review.fixedStockReference.unit+' × '+s.reps+(s.rir===null?'':' @ '+s.rir+' RIR'))))),
        review?.performanceReference&&h('section',{'data-performance-reference':true,className:'wpb-rewrite-support'},
            h('p',null,'Previous verified working sets on this exact equipment'),
            h('p',null,'Recorded '+new Date(review.performanceReference.completedAt).toLocaleDateString()+'. Warm-ups and other equipment are excluded.'),
            review.performanceReference.previousKind==='top_backoff'?
                h('p',{'data-performance-reference-prescription':true},'Previous prescription: top set and back-off work.'):
                h('p',{'data-performance-reference-prescription':true},'Previous prescription: '+review.performanceReference.previousPrescription.reps.join('–')+' reps · '+review.performanceReference.previousPrescription.rir+' RIR.'),
            h('ul',null,review.performanceReference.actualSets.map(s=>h('li',{key:s.position,'data-performance-reference-position':s.position},
                (s.strengthSetKind==='top'?'Top set':s.strengthSetKind==='backoff'?'Back-off set '+s.position:'Set '+s.position)+' · '+s.load+' '+(review.performanceReference.loadingMode==='bodyweight'?'added ':'')+review.performanceReference.unit+(bodyweightBandsMovementMode(EXERCISES.find(e=>e.id===exercise.identity.exerciseId))==='external_load'?' nominal resistance':'')+' × '+s.reps+(s.rir===null?'':' @ '+s.rir+' RIR'))))),
        review?.positionDecisions?.length>0&&h('ul',{'data-position-decisions':true},review.positionDecisions.map(d=>h('li',{key:d.position,'data-position-decision':d.position,'data-position-reason':d.reason},
            'Set '+d.position+' · '+({EQUIPMENT_MAXIMUM_REACHED:'No heavier weight registered; hold the verified load.',POSITION_EARNED_REP:'Earned another rep at the verified load.',HOLD_REVIEWED_REP_BRIDGE:'Repeat the reviewed flexible rep target; no higher target has been earned.',HOLD_VERIFIED_POSITION:'Hold the verified position.',POSITION_EARNED_INCREMENT:'Earned an available weight increase.',EXPLICIT_POSITION_CALIBRATION:'Explicit starting load for this set.',VERIFIED_POSITION_HARD_MISS:'Verified hard miss; review the lower available weight.'}[d.reason]??label(d.reason)),
            d.observedLoad!==undefined&&h('span',null,' Previous: '+d.observedLoad+' '+exercise.unit+' × '+d.observedReps+(d.observedRir===null?'':' @ '+d.observedRir+' RIR'))))),
        !review&&h('p',null,'These targets come from the saved workout issuance. The original load-review decision is not retained in this view.'),
        method&&h('p',null,'Progression: '+label(method)),
        exercise.legacyAdvancedIssuance&&h('p',null,'Reviewed legacy progression. Calibration is an issued target, not a strength estimate or historical result.'),
        exercise.strengthScheme&&h('p',null,'Strength prescription: top set and back-off work as issued.'),
        exercise.percentageProtocol&&h('p',null,'Reviewed percentage-based prescription.'),
        exercise.temporaryLoad&&h('p',null,'Temporary load adjustment applies to this workout only.'),
        working.some(r=>r.issuedTarget?.repBridge)&&h('p',null,'A reviewed rep-range bridge accounts for the available load increments.'),
        h('ul',null,working.map(r=>h('li',{key:r.id,'data-issued-physical-target':r.id},'Set '+r.position+' · '+physicalTarget(exercise.identity.exerciseId,r.issuedTarget)+' · '+r.issuedTarget.restSeconds+'s rest',
            JSON.stringify(r.target)!==JSON.stringify(r.issuedTarget)&&h('p',null,'Current target: '+physicalTarget(exercise.identity.exerciseId,r.target))))));
}
// Compact incumbent-style exercise context, projected only from catalog facts and issued rows.
function InlineWorkoutHistory({entry,busy,onClose,onPage}){
    const {result,scope,unit}=entry;
    const ready=result.status==='training_history_ready';
    const matches=r=>r.kind==='working'&&r.status==='performed'&&r.actual&&r.actual.unit===unit&&
        ['exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>r.identity[k]===scope[k]);
    const sessions=ready?result.workouts.map(w=>({w,rows:w.rows.filter(matches)})).filter(s=>s.rows.length):[];
    return h('section',{className:'wpb-m3-workout-history-preview','data-workout-inline-history':true,
        'data-inline-history-equipment-scope':ready?result.filter.equipmentScope??'':null,
        'data-inline-history-total':ready?result.total:null,'aria-label':'Verified exercise history'},
        h('h3',null,'Exercise history'),
        h('p',null,'Matching gym, equipment, attachment and '+unit+' only. Original archive is reference-only.'),
        ready?sessions.length?sessions.map(({w,rows})=>h('div',{key:w.workoutId},
            h('strong',null,new Date(w.finishedAt).toLocaleDateString()),
            h('ul',null,rows.map(r=>h('li',{key:r.id,'data-workout-history-row':r.id},(r.manualSupplementalSet?'Added set ':'Set ')+r.position+' · '+target(r.actual)))))):
            h('p',null,'No matching verified working sets on this page.'):
            h('p',{role:'status'},result.reason==='HISTORY_EXERCISE_UNAVAILABLE'?'No verified completed exercise history yet.':
                result.reason==='HISTORY_EQUIPMENT_SCOPE_UNAVAILABLE'?'No verified working sets on this exact equipment and unit yet.':'Verified history is unavailable.'),
        ready&&h('p',{className:'wpb-rewrite-support'},result.total+' matching completed workout'+(result.total===1?'':'s')),
        ready&&h('div',null,action('Newer history',()=>onPage(Math.max(0,result.offset-result.limit)),busy||result.offset===0,'text'),
            action('Older history',()=>onPage(result.offset+result.limit),busy||!result.hasMore,'text')),
        action('Close history',onClose,busy,'tonal'));
}
// The original heading owns info, history and skip. These controls only
// present exact issued facts or invoke the existing revision-bound roster event.
function WorkoutDurationChoice({busy,onInvalidate}){
    const [duration,setDuration]=useState(''),[custom,setCustom]=useState('30');
    return h('div',{className:'wpb-definitive-duration','data-workout-duration-choice':true},
        h('label',null,'Session length',h(UiField,{as:'select',name:'sessionDuration',disabled:busy,value:duration,
            onChange:e=>{setDuration(e.target.value);onInvalidate();}},
            h('option',{value:''},'Full prescribed session'),
            [45,30,20].map(minutes=>h('option',{key:minutes,value:String(minutes)},minutes+' minutes')),
            h('option',{value:'custom'},'Custom time'))),
        duration==='custom'&&h('label',null,'Available minutes',h(UiField,{type:'number',name:'customSessionMinutes',inputMode:'numeric',min:10,max:150,step:1,required:true,disabled:busy,value:custom,onChange:e=>{setCustom(e.target.value);onInvalidate();}})),
        h('p',{className:'wpb-rewrite-support'},duration==='custom'?'Enter 10–150 minutes. Your plan stays unchanged; review any omitted sets before starting.':'Short on time? Keep priority exercises. Skipped sets will not count as failed sets.'));
}
function WorkoutExerciseHeading({name,issued,active,slotId,busy,onHistory,onEquipment,onRoster,equipmentLabels={},setupCues=[]}){
    const [panel,setPanel]=useState(null);
    const catalog=issued?.customCatalog?.entry??EXERCISES.find(e=>e.id===issued?.identity.exerciseId);
    const choice={slotId,action:'omit'},review=reviewLiveRosterOmission(active,choice);
    const skipReview=panel?.kind==='skip'&&panel.revision===active.revision&&review.status==='live_roster_review';
    const close=()=>setPanel(null);
    const rows=active.rows.filter(r=>r.identity.slotId===slotId&&r.kind==='working');
    const setupRows=[...rows.reduce((groups,row)=>{
        const key=JSON.stringify([row.identity.gymId,row.identity.equipmentInstanceId,row.identity.attachmentId,row.target.unit]);
        const entry=groups.get(key)??{identity:row.identity,labels:equipmentLabels[row.id],unit:row.target.unit,performed:0,pending:0,total:0};
        entry.total++;if(row.status==='performed')entry.performed++;if(row.status==='pending')entry.pending++;
        groups.set(key,entry);return groups;
    },new Map()).entries()];
    const icon=(kind,title,Icon,onClick,disabled=false)=>h(UiAction,{type:'button',variant:'text','data-icon-only':true,
        className:'wpb-m3-heading-action','data-workout-tool':kind,'aria-label':title,title,disabled:busy||disabled,onClick},
        h(Icon,{size:18,'aria-hidden':true}));
    return h('div',{className:'wpb-m3-exercise-heading','data-workout-exercise-heading':slotId},
        h('h2',{className:'wpb-rewrite-logger-exercise'},name),
        h('div',{className:'wpb-m3-exercise-head-actions','aria-label':'Exercise heading actions'},
            icon('info','Exercise info for '+name,Info,()=>setPanel({kind:'info'})),
            icon('history','History for '+name,HistoryIcon,onHistory),
            icon('skip-exercise','Skip this exercise for today',SkipForward,()=>setPanel({kind:'skip',revision:active.revision}),review.status!=='live_roster_review')),
        panel?.kind==='info'&&h(SessionChoiceDialog,{title:name,onClose:close},
            h('div',{'data-workout-exercise-info':slotId},
                catalog&&h('p',null,libraryPrimary(catalog).map(label).join(' · ')),
                Array.isArray(catalog?.equipment)&&h('p',null,'Equipment: '+catalog.equipment.map(label).join(', ')),
                h('div',{'data-workout-registered-setups':slotId},
                    h('h3',null,'Workout equipment and setup'),
                    setupRows.map(([key,entry])=>h('div',{key,'data-workout-setup-scope':entry.identity.equipmentInstanceId},
                        h('strong',null,setupScopeText(entry.identity,entry.labels,setupRows.map(([,value])=>value))),
                        entry.labels?.benchAngleDegrees===undefined&&(catalog?.equipment??[]).includes('bench')&&h('p',null,benchAngleLabel(undefined)),
                        entry.labels?.pulleyPosition===undefined&&(catalog?.equipment??[]).includes('cable')&&h('p',null,pulleyPositionLabel(undefined)),
                        h('p',null,entry.performed+' logged · '+entry.pending+' pending · '+entry.total+' working sets · '+entry.unit))),
                    setupRows.length>1&&h('p',{className:'wpb-rewrite-support'},'Equipment changed during this workout. Logged sets retain their original setup.')),
                setupCues.length>0&&h('div',{'data-workout-setup-cues':slotId},h('h3',null,'Saved setup reminders'),h('p',{className:'wpb-rewrite-support'},'Exercise-level reminders. Verify these against the actual equipment.'),h('dl',null,setupCues.map(f=>h('div',{key:f.key},h('dt',null,f.key),h('dd',null,f.value))))),
                h('p',null,rows.length+' issued working sets'),
                h('ul',null,rows.map(r=>h('li',{key:r.id},'Set '+r.position+' · '+target(r.target)))),
                // Keep form help inside the incumbent information dialog,
                // not the set table or toolbar. Only exact canonical IDs
                // may use built-in illustrations; no custom variant inference.
                catalog&&!issued?.customCatalog&&h(WorkoutFormReference,{key:catalog.id,exercise:catalog,busy}),
                onEquipment&&action('Switch equipment',()=>{close();onEquipment();},busy,'tonal'),
                action('Close exercise info',close,busy,'text'))),
        skipReview&&h(SessionChoiceDialog,{title:'Skip this exercise for today?',onClose:close},
            h('div',{'data-heading-roster-review':slotId},
                h('p',null,'Skip '+name+' · '+review.workingSets+' working sets. The saved program is unchanged. You can restore this exercise before finishing.'),
                action('Apply exercise change',()=>{close();onRoster(choice);},busy,'primary'),
                action('Cancel exercise change',close,busy,'text'))));
}
function WorkoutExerciseContext({exerciseId,issued,rows}){
    const catalog=EXERCISES.find(e=>e.id===exerciseId),working=rows.filter(r=>r.kind==='working');
    const next=working.find(r=>r.status==='pending'),logged=working.filter(r=>r.status==='performed').length;
    const muscles=catalog?libraryPrimary(catalog).map(label):[];
    const method=issued?.legacyAdvancedIssuance?.context?.method??issued?.progressionContext?.method;
    const count=next?'Set '+next.position+' of '+working.length:logged+' of '+working.length+' working sets logged';
    return h('div',{className:'wpb-m3-workout-slot-context','data-workout-exercise-context':exerciseId},
        h('p',null,[count,...muscles].join(' · ')),
        h('div',{className:'wpb-m3-workout-context-meta'},
            next&&logged>0&&h('span',null,logged+' logged'),
            method&&h('span',{'data-issued-progression':true},h(TrendingUp,{size:14,'aria-hidden':true}),label(method)+' progression'),
            catalog?.flags?.compound===true&&h(UiTag,null,'Compound'),
            catalog?.flags?.compound===false&&h(UiTag,null,'Isolation')));
}
function ReviewedBlockSummary({weeks}){
    const blocks=[...new Set(weeks.map(w=>w.blockId))].map(id=>weeks.filter(w=>w.blockId===id));
    const range=values=>{const lo=Math.min(...values),hi=Math.max(...values);return lo===hi?String(lo):lo+'–'+hi;};
    return h('div',{'data-review-phase-summary':true},
        h('h3',null,'Reviewed blocks'),
        h('div',{className:'wpb-rewrite-record-grid'},blocks.map(block=>{
            const audited=block.every(w=>w.audit?.status==='pass'&&Number.isFinite(w.audit.workingSets));
            const times=block.flatMap(w=>w.sessions.map(s=>w.audit?.days?.find(d=>d.dayId===s.dayId)?.seconds));
            const duration=times.length>0&&times.every(Number.isFinite)?range(times.map(t=>Math.ceil(t/60)))+' min/session':'Duration not fully audited';
            return h('div',{key:block[0].blockId,'data-review-phase-block':block[0].blockId},
                h('strong',null,phaseTitle(block[0].phase)),
                h('small',null,'Weeks '+range(block.map(w=>w.absoluteWeek))),
                h('span',null,audited?range(block.map(w=>w.audit.workingSets))+' working sets/week':'Weekly dose not fully audited'),
                h('span',null,duration),
                h('small',null,range(block.map(w=>w.sessions.length))+' sessions/week'));
        })));
}
function ReconstructionWeekNavigation({proposal,busy}){
    const [selected,setSelected]=useState('');
    const root=useRef(null);
    const open=()=>{
        const region=root.current?.closest('[data-settings-review]');
        const target=[...(region?.querySelectorAll('[data-reviewed-week-card]')??[])].find(el=>el.dataset.reviewedWeekCard===selected);
        if(!target)return;
        const main=target.closest('main'),chrome=main?.querySelector('.wpb-rewrite-chrome');
        if(main)main.scrollTop=Math.max(0,main.scrollTop+target.getBoundingClientRect().top-main.getBoundingClientRect().top-(chrome?.getBoundingClientRect().height??0)-12);
        target.focus({preventScroll:true});
    };
    return h('div',{ref:root,'data-reconstruction-week-navigation':true,className:'wpb-rewrite-week-navigation'},
        h('label',null,'Inspect a reviewed week',h(UiField,{as:'select',value:selected,disabled:busy,onChange:e=>setSelected(e.target.value)},
            h('option',{value:''},'Choose a week'),proposal.diff.map(d=>{const w=proposal.plan.weeks.find(w=>w.absoluteWeek===d.week);return h('option',{key:d.week,value:String(d.week)},'Week '+d.week+(w?' · '+phaseTitle(w.phase):'')+' · '+d.proposedSets+' sets');}))),
        action('Go to reviewed week',open,busy||!selected,'tonal'));
}
function ReconstructionScopeActions({plan,busy,onReview}){
    const [from,setFrom]=useState('');
    const eligible=plan.weeks.filter((w,i)=>w.status==='planned'&&plan.weeks.slice(i).every(x=>x.status==='planned'));
    const fromIndex=from?plan.weeks.findIndex(w=>w.id===from):-1;
    const scope=fromIndex>=0?plan.weeks.slice(fromIndex):plan.weeks.filter(w=>w.status==='planned');
    const archivedCount=(plan.archivedBlocks??[]).reduce((n,b)=>n+b.weeks.length,0);
    return h('div',{'data-reconstruction-scope':true},
        h('label',null,'Review scope',h(UiField,{as:'select','data-reconstruction-start-week':true,value:from,disabled:busy||!eligible.length,onChange:e=>setFrom(e.target.value)},
            h('option',{value:''},'All unissued weeks'),eligible.map(w=>h('option',{key:w.id,value:w.id},'From Week '+w.absoluteWeek+' · '+phaseTitle(w.phase))))),
        h('dl',{className:'wpb-rewrite-review-metrics'},
            h('div',null,h('dt',null,'Weeks in this review'),h('dd',{'data-reconstruction-selected-count':true},scope.length)),
            h('div',null,h('dt',null,'Weeks outside this review'),h('dd',{'data-reconstruction-outside-count':true},plan.weeks.length+archivedCount-scope.length)),
            archivedCount>0&&h('div',null,h('dt',null,'Archived weeks protected'),h('dd',{'data-reconstruction-archived-count':true},archivedCount))),
        from&&h('p',{className:'wpb-rewrite-support'},'Earlier weeks stay unchanged, including their prescriptions and predecessor evidence. The review never expands this scope.'),
        h('div',{className:'wpb-rewrite-management-actions'},['optimize','refresh'].map(op=>h('div',{key:op,className:'wpb-rewrite-management-option'},
            h('strong',null,label(op)),h('p',null,op==='optimize'?'Review potential improvements using the saved programming choices.':'Reconstruct selected future weeks using the saved recipe.'),
            action(label(op),()=>onReview(op,undefined,from||undefined),busy||!scope.length,op==='optimize'?'primary':'tonal')))));
}
function ReconstructionOverview({proposal}){
    const rows=proposal.diff,changed=rows.filter(d=>d.added?.length||d.removed?.length||d.changed?.length);
    const sum=key=>rows.reduce((n,d)=>n+(d[key]??0),0);
    const isEdit=['optimize','refresh'].includes(proposal.operation);
    const before=sum('previousSets'),after=sum('proposedSets');
    const proposed=proposal.plan.weeks.filter(w=>rows.some(d=>d.week===w.absoluteWeek));
    const protectedWeeks=proposal.plan.weeks.filter(w=>w.status!=='planned').length;
    const comparable=isEdit?rows.filter(d=>Number.isFinite(d.previousSets)&&Number.isFinite(d.proposedSets)).map(d=>({week:d.week,before:d.previousSets,after:d.proposedSets,delta:d.proposedSets-d.previousSets})):[];
    const largestReduction=comparable.filter(d=>d.delta<0).sort((a,b)=>a.delta-b.delta||a.week-b.week)[0];
    const largestIncrease=comparable.filter(d=>d.delta>0).sort((a,b)=>b.delta-a.delta||a.week-b.week)[0];
    const doseText=d=>'Week '+d.week+' · '+d.before+' → '+d.after+' sets ('+(d.delta>0?'+':'')+d.delta+')';
    return h('div',{className:'wpb-rewrite-review-overview','data-reconstruction-overview':true},
        h('p',{className:'wpb-rewrite-support'},isEdit?'Selected unissued weeks only. No change is saved until you approve.':'Review the proposed training before applying.'),
        isEdit&&h('p',{'data-reviewed-reconstruction-scope':true},'Reviewed weeks: '+proposed.map(w=>w.absoluteWeek).join(', ')+' · '+(proposal.plan.weeks.length-proposed.length)+' weeks outside this review.'),
        h('dl',{className:'wpb-rewrite-review-metrics'},
            h('div',null,h('dt',null,'Reviewed weeks'),h('dd',null,rows.length)),
            h('div',null,h('dt',null,'Working sets across reviewed weeks'),h('dd',null,isEdit?before+' → '+after:after)),
            h('div',null,h('dt',null,'Weeks with exercise changes'),h('dd',null,changed.length)),
            isEdit&&h('div',null,h('dt',null,'Issued or completed weeks retained'),h('dd',null,protectedWeeks))),
        comparable.length>0&&h('div',{'data-reconstruction-weekly-change':true,className:'wpb-rewrite-weekly-change'},
            h('h3',null,'Weekly volume changes'),
            h('dl',{className:'wpb-rewrite-review-metrics'},
                h('div',null,h('dt',null,'Largest weekly reduction'),h('dd',null,largestReduction?doseText(largestReduction):'None in comparable weeks')),
                h('div',null,h('dt',null,'Largest weekly increase'),h('dd',null,largestIncrease?doseText(largestIncrease):'None in comparable weeks')),
                h('div',null,h('dt',null,'Weeks compared'),h('dd',null,comparable.length+' of '+rows.length))),
            h('details',{'data-reconstruction-all-weeks':true},h(UiSummary,{variant:'disclosure'},'All comparable weekly set totals'),
                h('table',{className:'wpb-rewrite-dose-table'},h('thead',null,h('tr',null,...['Week','Before','After','Change'].map(col=>h('th',{key:col,scope:'col'},col)))),
                    h('tbody',null,comparable.map(d=>h('tr',{key:d.week,'data-reconstruction-week-dose':d.week},h('th',{scope:'row'},d.week),h('td',null,d.before),h('td',null,d.after),h('td',null,(d.delta>0?'+':'')+d.delta)))))),
            h('p',{className:'wpb-rewrite-support'},'Review reductions by muscle and day below; changes in weekly totals do not establish equivalent coverage.')),
        ['create_program','create_cycle','create_continuous'].includes(proposal.operation)&&proposal.plan.calendar&&h('div',{'data-reviewed-creation-calendar':true},
            h('h3',null,proposal.plan.calendar.mode==='strict'?'Reviewed training dates':'Flexible training order'),
            proposal.plan.calendar.mode==='strict'?h('div',null,
                h('p',null,'First week begins '+proposal.plan.calendar.anchorDate+' · '+proposal.plan.calendar.entries.length+' scheduled sessions'),
                h('ul',null,proposal.plan.calendar.entries.filter(e=>e.absoluteWeek===1).map(e=>h('li',{key:e.id},label(e.dayId)+' · '+e.date))),
                h('p',null,'Last scheduled session: '+proposal.plan.calendar.entries.at(-1)?.date)):
                h('p',null,'Workouts remain undated until issued. Train in plan order; exact dates may be reviewed later.')),
        proposed.length>0&&h(ReviewedBlockSummary,{weeks:proposed}),
        h('p',null,'Inspect individual workouts, before/after muscle volume and daily sets below. Totals are not a substitute for the individual prescriptions.'));
}
function ExercisePairEditor({week,plan,busy,onReview,focusedDay=null}){
    const [localDay,setDay]=useState(focusedDay??week.sessions[0]?.dayId??'');
    const dayId=focusedDay??localDay;
    const [groupId,setGroup]=useState('');
    const [kind,setKind]=useState('ordered_sequence');
    const [a,setA]=useState(''),[b,setB]=useState('');
    const [transition,setTransition]=useState('15'),[scope,setScope]=useState('block');
    const session=week.sessions.find(s=>s.dayId===dayId);
    const groups=session?.executionGroups??[];
    const name=e=>planExerciseName(plan,e.exerciseId);
    useEffect(()=>{if(focusedDay){setDay(focusedDay);setGroup('');setKind('ordered_sequence');setA('');setB('');setTransition('15');}},[focusedDay]);
    const field=(title,value,choices,change)=>h('label',null,title,h(UiField,{as:'select',value,disabled:busy,onChange:e=>change(e.target.value)},
        choices.map(([id,caption])=>h('option',{key:id,value:id},caption))));
    const choose=id=>{
        setGroup(id);const g=groups.find(g=>g.id===id);
        setKind(g?.kind??'ordered_sequence');setA(g?.optionIds[0]??'');setB(g?.optionIds[1]??'');
        setTransition(String(g?.schedule?.transitionSeconds??15));
    };
    const submit=action=>onReview({kind:'edit_exercise_pair',pairEdit:{action,weekId:week.id,scope,dayId,
        ...(groupId?{groupId}:{}),...(action==='upsert'?{kind,optionIds:[a,b],...(kind==='superset'?{transitionSeconds:Number(transition)}:{})}:{})}});
    const valid=a&&b&&a!==b&&(kind!=='superset'||Number.isInteger(Number(transition))&&Number(transition)>=5&&Number(transition)<=120);
    const choices=[['','Choose exercise'],...(session?.exercises??[]).map(e=>[e.slotId,name(e)+' · '+e.sets+' sets'])];
    return h('details',{'data-exercise-pair-editor':true},
        h('summary',null,'Edit exercise pairs · Week '+week.absoluteWeek),
        h('p',null,'Sequential pairs finish all sets of A before B with normal rest. Supersets alternate sets. Review preserves every prescribed set; moving B directly after A is shown before approval.'),
        focusedDay?h('p',{'data-pair-focused-day':focusedDay},'Workout: '+sessionName(session)):field('Workout',dayId,week.sessions.map(s=>[s.dayId,s.label??label(s.dayId)]),id=>{setDay(id);choose('');}),
        field('Pair',groupId,[['','New pair'],...groups.map(g=>[g.id,g.optionIds.map(id=>name(session.exercises.find(e=>e.slotId===id))).join(' + ')])],choose),
        field('Execution',kind,[['ordered_sequence','Sequential pair (A then B)'],['superset','Alternating superset']],setKind),
        field('First exercise',a,choices,setA),field('Second exercise',b,choices,setB),
        kind==='superset'&&h('label',null,'Transition seconds',h(UiField,{type:'number',min:5,max:120,value:transition,disabled:busy,onChange:e=>setTransition(e.target.value)})),
        field('Scope',scope,[['block','All unissued weeks in this block'],['week','This week only']],setScope),
        action('Review pair change',()=>submit('upsert'),busy||!valid,'primary'),
        groupId&&action('Review unpair',()=>submit('remove'),busy));
}
function ReviewedDoseComparison({comparison}){
    const format=n=>n===null?'—':(n/1000).toLocaleString(undefined,{maximumFractionDigits:2});
    const groups=[['direct.','Direct working sets'],['fractional.','Fractionally credited sets'],['region.','Regional credits']];
    return h('details',{'data-review-dose-comparison':true},
        h(UiSummary,{variant:'disclosure'},'Muscle volume and daily sets'),
        h('p',null,'Direct sets, fractional credits and regional credits are different measurements. Do not add them together. A dash means no prior comparison.'),
        groups.map(([prefix,title])=>{
            const rows=comparison.ledger.filter(t=>t.id.startsWith(prefix)&&(t.before>0||t.after>0));
            return rows.length>0&&h('table',{key:prefix,'data-review-dose-kind':prefix.slice(0,-1)},
                h('caption',null,title),h('thead',null,h('tr',null,h('th',{scope:'col'},'Muscle'),h('th',{scope:'col'},'Before'),h('th',{scope:'col'},'After'))),
                h('tbody',null,rows.map(t=>h('tr',{key:t.id},
                    h('th',{scope:'row'},label(t.id.slice(prefix.length))),
                    h('td',null,format(t.before)),h('td',null,format(t.after))))));
        }),
        h('h4',null,'Daily working sets'),
        h('ul',null,comparison.proposedDays.map(day=>{
            const prior=comparison.previousDays?.find(x=>x.dayId===day.dayId);
            return h('li',{key:day.dayId},label(day.dayId)+': '+(prior?prior.workingSets+' → ':'')+day.workingSets+
                ' working sets; '+(prior?prior.singleSetAccessories+' → ':'')+day.singleSetAccessories+' one-set accessories');
        })));
}
function ReviewedTimeAndProtection({week,prior,plan}){
    if(!week)return null;
    const minutes=w=>w?.audit?.status==='pass'&&w.audit.days?.length===w.sessions.length&&w.audit.days.every(d=>Number.isFinite(d.seconds))?
        (w.audit.days.reduce((sum,d)=>sum+d.seconds,0)/60).toLocaleString(undefined,{maximumFractionDigits:1}):null;
    const before=minutes(prior),after=minutes(week);
    const protectedRows=week.sessions.flatMap(s=>s.exercises.filter(e=>week.protectedSlotIds?.includes(e.slotId)).map(e=>({e,day:s.label??label(s.dayId)})));
    return h('div',{'data-reviewed-time-protection':true},
        h('p',null,'Audited weekly session time: '+(before!==null?before+' → ':'')+(after!==null?after+' min':'Not available')),
        h('p',null,protectedRows.length+' explicitly protected exercise slots in this proposed week'),
        protectedRows.length>0&&h('details',null,h(UiSummary,{variant:'disclosure'},'Inspect protected exercise slots'),
            h('ul',null,protectedRows.map(({e,day})=>h('li',{key:e.slotId},day+' · '+planExerciseName(plan,e.exerciseId)+' · '+e.sets+' sets')))));
}
function ReviewedProgrammingChanges({diff,week,prior,plan,priorPlan}){
    const slots=w=>new Map((w?.sessions??[]).flatMap(s=>s.exercises.map(e=>[e.slotId,{day:s.label??label(s.dayId),exercise:e}])));
    const next=slots(week),before=slots(prior);
    const describe=(row,sourcePlan)=>{
        if(!row)return null;
        const e=row.exercise,p=e.prescription??{};
        return row.day+' · '+planExerciseName(sourcePlan,e.exerciseId)+' · '+e.sets+' sets'+
            (Array.isArray(p.reps)?' · '+p.reps.join('–')+' reps':'')+(Number.isFinite(p.rir)?' · '+p.rir+' RIR':'')+
            (Number.isFinite(p.restSeconds)?' · '+p.restSeconds+'s rest':'');
    };
    const changed=diff.changed??[],removed=diff.removed??[],added=diff.added??[],amp=diff.amplifiers;
    if(!changed.length&&!removed.length&&!amp?.removed?.length&&!amp?.added?.length&&(!prior||!added.length))return null;
    return h('details',{'data-review-programming-changes':true},
        h(UiSummary,{variant:'disclosure'},'Exercise and technique changes'),
        changed.length>0&&h('ul',null,changed.map(id=>h('li',{key:id},h('strong',null,'Changed · '+label(id)),
            before.has(id)&&h('p',null,'Before: '+describe(before.get(id),priorPlan)),
            next.has(id)&&h('p',null,'Proposed: '+describe(next.get(id),plan))))),
        removed.length>0&&h('ul',null,removed.map(id=>h('li',{key:id},'Removed · '+(describe(before.get(id),priorPlan)??label(id))))),
        prior&&added.length>0&&h('ul',null,added.map(id=>h('li',{key:id},'Added · '+(describe(next.get(id),plan)??label(id))))),
        amp&&h('p',null,'Advanced technique prescriptions: '+amp.before+' → '+amp.after),
        amp?.removed?.length>0&&h('ul',null,amp.removed.map((a,i)=>h('li',{key:a.slotId+':'+i},
            'Removed '+label(a.type)+' · '+label(a.slotId)+' · '+label(a.reason)))),
        amp?.added?.length>0&&h('ul',null,amp.added.map((a,i)=>h('li',{key:a.slotId+':'+i},
            'Added '+label(a.type)+' · '+label(a.slotId)))));
}
function ReviewedWeekRoster({week,plan}){
    if(!week)return null;
    return h('details',{'data-reviewed-week':week.absoluteWeek},
        h('summary',null,label(week.phase)+' · View workouts'),
        week.sessions.map(s=>h('div',{key:s.dayId,'data-reviewed-day':s.dayId,...(s.intent?{'data-reviewed-day-intent':s.intent}:{})},
            h('h4',null,reviewedSessionName(s)),
            week.audit?.status==='pass'&&Number.isFinite(week.audit.days?.find(d=>d.dayId===s.dayId)?.seconds)&&
                h('p',{'data-reviewed-session-minutes':true,className:'wpb-rewrite-support'},'Audited estimate: '+(week.audit.days.find(d=>d.dayId===s.dayId).seconds/60).toLocaleString(undefined,{maximumFractionDigits:1})+' min'),
            h('ul',{'data-reviewed-prescriptions':true},s.exercises.map(e=>{
                const p=e.prescription??{};
                const band=Array.isArray(p.reps)?p.reps.join('–')+' reps':null;
                return h('li',{key:e.slotId,'data-reviewed-slot':e.slotId,'data-reviewed-exercise':e.exerciseId,'data-reviewed-role':p.role},
                    h('strong',null,planExerciseName(plan,e.exerciseId)),
                    h('p',{'data-reviewed-core':true},[e.sets+' working sets',band,Number.isFinite(p.rir)?p.rir+' RIR':null,
                        Number.isFinite(p.restSeconds)?p.restSeconds+'s rest':null,p.progressionMethod?label(p.progressionMethod):null].filter(Boolean).join(' · ')),
                    p.strengthScheme&&h('p',null,'Top/back-off scheme · '+p.strengthScheme.rows.map(r=>label(r.kind)+' '+r.reps.join('–')+' reps @ '+r.rir+' RIR').join(' · ')),
                    p.percentageProtocol&&h('div',{'data-reviewed-percentage-protocol':p.percentageProtocol.scheme},
                        h('p',null,'Reviewed percentage prescription · '+(builderPercentageOption(p.percentageProtocol)?.label??label(p.percentageProtocol.scheme))+
                            ' · '+label(p.percentageProtocol.basisKind)+(p.percentageProtocol.deload?' · Deload':'')+
                            (p.percentageProtocol.stage?' · Stage '+p.percentageProtocol.stage:'')),
                        h('ol',null,p.percentageProtocol.rows.map(t=>h('li',{key:t.position,'data-reviewed-percentage-position':t.position,
                            'data-reviewed-percentage-permille':t.permille,'data-reviewed-percentage-reps':t.reps,'data-reviewed-percentage-rir':t.rir},
                            (t.permille/10)+'% · '+t.reps+' reps · '+t.rir+' RIR'+(t.amrap?' · Optional extra reps with reserve':'')))),
                        h('p',null,'Exact weights require a separate reviewed basis and registered equipment.')),
                    p.advancedTechnique&&h('p',null,'Optional '+label(p.advancedTechnique.type)+' after the eligible final actual working set.'),
                    p.repFlex&&h('p',null,'Temporary rep bridges permitted within '+p.repFlex.min+'–'+p.repFlex.max+' reps when verified equipment and capacity support them.'));
            })),
            s.executionGroups?.length>0&&h('p',null,'Fixed execution groups: '+s.executionGroups.map(g=>label(g.kind)+' ('+g.optionIds.map(label).join(' + ')+')').join(' · ')))));
}
// These are transient form drafts. Only explicit form submission sends the
// reviewed actual through the revision-bound workout event; selecting a chip or
// applying a previous load cannot mutate an issued prescription or its history.
function WorkoutEffortDraft({initial,planned,palette,busy}){
    const [value,setValue]=useState(initial??'');
    const [reported,setReported]=useState(false);
    const [unknownSelected,setUnknownSelected]=useState(false);
    const [exactOpen,setExactOpen]=useState(false);
    const beyond=value!==''&&Number(value)>4;
    return h('div',{'data-effort-picker':true,className:'wpb-m3-effort'},
        h('button',{type:'button',className:'hit wpb-m3-effort-exact-link','data-effort-exact-toggle':true,
            'aria-label':'Enter exact reps in reserve (optional)','aria-expanded':exactOpen,disabled:busy,onClick:()=>setExactOpen(v=>!v)},
            beyond?'Reps in reserve · '+value:'Reps in reserve (optional)'),
        h('span',{className:'wpb-rewrite-support','data-planned-effort':true},'Plan: '+(planned==null?'not set':planned+' RIR')),
        h('input',{type:'hidden',name:'rirSource',value:reported?'reported':'prefilled'}),
        h(OriginalEffortChoices,{expressive:true,palette,value:value===''?null:Math.min(4,Number(value)),capped:true,includeUnknown:true,unknownSelected,disabled:busy,onChoose:v=>{setValue(v===null?'':String(v));setUnknownSelected(v===null);setReported(true);setExactOpen(false);}}),
        h('div',{hidden:!exactOpen,className:'wpb-m3-effort-exact-field'},
            h('label',null,'Exact RIR (0–10, or blank)',h(UiField,{bare:true,className:'mono wpb-m3-set-value',name:'rir',type:'number',inputMode:'numeric',min:0,max:10,step:1,
                'aria-label':'RIR (optional)',disabled:busy,value,enterKeyHint:'done',onFocus:selectWorkoutNumericInput,onClick:selectWorkoutNumericInput,
                onKeyDown:e=>{workoutNumericEnter(e,null,'form');if(e.key==='Enter'){setReported(true);setExactOpen(false);}},onChange:e=>{setValue(e.target.value);setUnknownSelected(e.target.value==='');setReported(true);}}))));

}
function ActualDraftSteppers({stock,unit,busy,readOnlyLoad,onLoadDraft}){
    const known=stock?.unit===unit&&Array.isArray(stock.loads)&&stock.loads.length>0;
    const step=(button,name,direction)=>{
        const field=button.closest('form')?.elements.namedItem(name);
        if(!field||field.disabled||field.readOnly||field.value==='')return;
        const current=Number(field.value);
        if(name==='reps'){
            if(Number.isInteger(current)&&current>=1&&current<=100){field.value=String(Math.max(1,Math.min(100,current+direction)));field.dispatchEvent(new Event('input',{bubbles:true}));}
        }else if(known){
            const n=loadHundredths(current);if(n===null)return;
            const next=direction>0?nextLoadAbove(stock.loads,n):loadAtOrBelow(stock.loads,n-1);
            if(next!==null){field.value=String(next/100);onLoadDraft?.(field.value);field.dispatchEvent(new Event('input',{bubbles:true}));}
        }
    };
    const controls=(name,title,disabled)=>h('div',{className:'wpb-m3-actual-step-group'},
        h('span',null,title),h(OriginalActualStepButton,{label:'Decrease '+name,glyph:'−',disabled,onStep:el=>step(el,name,-1)}),
        h(OriginalActualStepButton,{label:'Increase '+name,glyph:'+',disabled,onStep:el=>step(el,name,1)}));
    return h('div',{'data-actual-steppers':true,'data-verified-step-stock':known?'yes':'no',className:'wpb-m3-actual-steppers'},
        controls('load','Weight',busy||readOnlyLoad||!known),controls('reps','Reps',busy),
        !known&&!readOnlyLoad&&h('p',null,'Enter weight directly · stock unverified.'));
}
const workoutReviewLabels={liveAdjustmentEnabled:'Live target review',adaptiveRestEnabled:'Adaptive rest review'};
// A saved provenance disclosure, not a source re-import or a load decision.
function ImportedProgramSource({plan}){
    const source=plan.sharedImport;
    if(!source)return null;
    return h('details',{'data-imported-program-source':source.sourceFingerprint},
        h(UiSummary,{variant:'disclosure'},'Imported program source'),
        h('p',null,source.legacySource?'Original PI2 program · explicitly mapped prescriptions':'Portable program share'),
        h('dl',null,
            h('div',null,h('dt',null,'Source fingerprint'),h('dd',{style:{overflowWrap:'anywhere'}},source.sourceFingerprint)),
            h('div',null,h('dt',null,'Share format'),h('dd',null,source.policyVersion)),
            source.repeatWeeks!==undefined&&h('div',null,h('dt',null,'Imported repeat weeks'),h('dd',{'data-imported-repeat-weeks':source.repeatWeeks},source.repeatWeeks)),
            source.legacySource&&h('div',null,h('dt',null,'Original source weeks'),h('dd',{'data-imported-original-weeks':source.legacySource.sourceWeeks},source.legacySource.sourceWeeks)),
            source.legacySource&&h('div',null,h('dt',null,'Original source settings'),h('dd',{'data-imported-original-config':JSON.stringify(source.legacySource.sourceConfig)},source.legacySource.sourceConfig.join(' / ')))),
        source.independentLoadCalibrationRequired===true&&h('p',{'data-imported-calibration-required':true},'Imported prescriptions require independent calibration or verified load history. No sender load targets were imported.'),
        source.originalHistoryNotImported===true&&h('p',{'data-imported-history-excluded':true},'The source training history was not imported. Your own verified records remain separate.'),
        h('p',{className:'wpb-rewrite-support'},'This is the saved source lineage. It does not imply that later program edits are identical to the original share.'));
}
function ProgramNameEditor({plan,busy,onReview}){
    const original=plan.preferences.name??plan.name??plan.id;
    const [value,setValue]=useState(original);
    const name=value.trim(),valid=name.length>0&&name.length<=80&&name!==original;
    return h('details',{'data-program-name-editor':true},h(UiSummary,{variant:'disclosure'},'Rename program'),
        h('form',{onSubmit:e=>{e.preventDefault();if(valid&&!busy)onReview({kind:'rename_program',programName:name});}},
            h('label',null,'Program name',h(UiField,{name:'programName',value,maxLength:80,disabled:busy,onChange:e=>setValue(e.target.value)})),
            h('p',{className:'wpb-rewrite-support'},'Only the name changes. Saved workouts and prescriptions are retained.'),
            action('Review program name',undefined,busy||!valid,'tonal',{type:'submit'})));
}
const readinessModeLabels={off:'Off',advisory:'Show advice',review:'Require acknowledgement when flagged'};
function ReadinessModePreferences({plan,busy,onReview,onInvalidate}){
    const before=plan.preferences.readinessMode??'off',[mode,setMode]=useState(before);
    const locked=!!plan.futureBlockIntent||!!plan.legacyPercentageMigration||
        !!plan.legacyContinuousRehearsal&&!plan.legacyQueuedRenewal||!plan.weeks.some(w=>w.status==='planned')||
        plan.weeks.some(w=>w.status==='issued');
    return h('form',{'data-readiness-mode-preferences':true,onSubmit:e=>{
        e.preventDefault();if(!busy&&!locked&&mode!==before)onReview({kind:'configure_workout_reviews',workoutReviews:{readinessMode:mode}});
    }},
        h('label',null,'Readiness before workouts',h(UiField,{as:'select',name:'readinessMode',value:mode,disabled:busy||locked,onChange:e=>{onInvalidate?.();setMode(e.target.value);}},
            Object.entries(readinessModeLabels).map(([value,title])=>h('option',{key:value,value},title)))),
        h('p',{className:'wpb-rewrite-support'},'Review recorded recent training and estimated workload against saved thresholds. No automatic load or set changes.'),
        locked&&h('p',null,'Finish the current training boundary before changing this preference.'),
        action('Review readiness preference',undefined,busy||locked||mode===before,'tonal',{type:'submit'}));
}
function WorkoutReviewPreferences({plan,busy,onReview}){
    const before={liveAdjustmentEnabled:plan.preferences.liveAdjustmentEnabled===true,adaptiveRestEnabled:plan.preferences.adaptiveRestEnabled===true};
    const [choices,setChoices]=useState(before);
    const locked=!!plan.futureBlockIntent||!!plan.legacyPercentageMigration||
        !!plan.legacyContinuousRehearsal&&!plan.legacyQueuedRenewal||!plan.weeks.some(w=>w.status==='planned')||
        plan.weeks.some(w=>w.status==='issued');
    return h('form',{'data-workout-review-preferences':true,onSubmit:e=>{e.preventDefault();
        onReview({kind:'configure_workout_reviews',workoutReviews:choices});}},
        h('p',null,'These permissions apply only when a future ordinary workout is issued. They allow a review, not an automatic change.'),
        ...Object.entries(workoutReviewLabels).map(([key,title])=>h('label',{key},
            h(UiField,{type:'checkbox',name:key,checked:choices[key],disabled:busy||locked,
                onChange:e=>setChoices(q=>({...q,[key]:e.target.checked}))}),title)),
        locked?h('p',null,'Finish or review the existing training boundary before changing these permissions.'):null,
        action('Review workout permissions',undefined,busy||locked||Object.keys(before).every(k=>before[k]===choices[k]),'tonal',{type:'submit'}));
}

// Explicit composition disclosure uses the exact proposed saved row,
// not independent UI guesses or a mutable profile definition.
function RetainedPersonalReviewDetails({plan,d,kind}){
    const row=plan.weeks.find(w=>w.id===d.weekId)?.sessions.find(s=>s.dayId===d.dayId)?.exercises.find(e=>e.slotId===d.slotId);
    if(!row?.exerciseId.startsWith('custom:'))return null;
    const p=row.prescription;
    if(kind==='prescription'&&p.restAdjustment)
        return h('p',{'data-retained-personal-rest':true},'Your reviewed rest stays at '+p.restSeconds+' seconds.');
    if(kind==='rest'&&row.reviewedPrescription?.progression==='engine')
        return h('p',{'data-retained-personal-prescription':true},'Your reviewed prescription stays at '+row.sets+' × '+p.reps.join('–')+' · '+p.rir+' RIR. '+label(p.progressionMethod)+' progression stays unchanged.');
    return null;
}
function ProgramPrescriptionEditor({week,plan,busy,onReview,hasRecipe,focusedDay=null,focusedSlot=null}){
    const continuousPersonal=!!(plan.customCatalogSnapshots&&plan.continuous);
    const continuousScope=continuousPersonalRestScope(plan,week);
    if(plan.customCatalogSnapshots&&(plan.continuous&&!continuousScope||plan.archivedBlocks?.length||plan.futureBlockIntent||!plan.constructionRecipe))
        return h('p',{'data-personal-prescription-protected':true},'Personal prescription changes require an exact saved construction. Renewal boundaries and archived training retain their reviewed programming.');
    const catalog=planCustomCatalog(plan,EXERCISES);
    const eligible=week.sessions.flatMap(s=>s.exercises.flatMap(e=>{
        const bounds=continuousPersonal?null:manualProgramPrescriptionBounds(week,s,e,catalog);
        const methodWeek=continuousPersonal?continuousPersonalMethodReviewWeek(plan,week,s,e):week;
        const methodBounds=methodWeek?personalMethodSwitchBounds(methodWeek,s,e,catalog,{allowReviewedRest:continuousPersonal}):null;
        const methodReset=continuousPersonal&&e.reviewedPrescription?.method!==undefined&&continuousPersonalRestSelection(week,s,e);
        if(!bounds&&!methodBounds&&!methodReset)return [];
        // A recipe-owned method is editable through its separate method
        // control only; dose and effort inputs remain unavailable.
        return [{s,e,bounds:bounds?(e.exerciseId.startsWith('custom:')?{...bounds,methods:[e.prescription.progressionMethod]}:bounds):null,methodBounds,methodReset}];
    }));
    return h('details',{'data-program-prescription-editor':true,open:focusedSlot?true:undefined},h('summary',null,continuousPersonal?'Edit progression for this week':'Edit sets, reps, effort and progression'),
        h('p',null,continuousPersonal?'Review the progression method for a saved personal exercise in this week only. Sets, reps, effort, rest, the next week and Coach renewal stay unchanged.':'Review one unissued exercise. Saved training limits and verified load progression remain in force. The exact roster must still fit; issued workouts never change.'),
        !hasRecipe?h('p',null,'A verified construction recipe is required.'):!eligible.length?h('p',null,'No ordinary editable prescriptions in this week.'):null,
        hasRecipe&&focusedSlot&&!eligible.some(({s,e})=>s.dayId===focusedDay&&e.slotId===focusedSlot)&&h('p',{'data-program-slot-prescription-protected':true},'This exercise has no editable prescription in the selected week.'),
        hasRecipe&&eligible.map(({s,e,bounds,methodBounds,methodReset})=>{
            const p=e.prescription;
            const methodControl=(methodBounds||methodReset)&&action(methodReset?'Restore scheduled progression':'Review switch to '+(p.progressionMethod==='double'?'dynamic':'double')+' progression',()=>onReview({
                kind:'edit_program_prescription',prescriptionEdit:{weekId:week.id,dayId:s.dayId,slotId:e.slotId,
                    sets:e.sets,reps:p.reps,rir:p.rir,method:p.progressionMethod==='double'?'dynamic':'double',...(methodReset?{resetMethod:true}:{})}
            }),busy,'text',{type:'button',...(methodReset?{'data-personal-method-reset':true}:{'data-personal-method-switch':true})});
            if(!bounds)return h('div',{key:e.slotId,'data-program-prescription-slot':e.slotId,'data-program-editor-day':s.dayId,'data-program-editor-slot':e.slotId,hidden:!!focusedDay&&focusedDay!==s.dayId||!!focusedSlot&&focusedSlot!==e.slotId},h('h3',null,planExerciseName(plan,e.exerciseId)),
                h('p',null,'Saved prescription · '+e.sets+' × '+p.reps.join('–')+' · '+p.rir+' RIR'),methodControl);
            const field=(name,title,value,[min,max])=>h('label',{key:name},title,h(UiField,{name,type:'number',min,max,step:1,required:true,defaultValue:value,disabled:busy}));
            return h('form',{key:e.slotId,'data-program-prescription-slot':e.slotId,'data-program-editor-day':s.dayId,'data-program-editor-slot':e.slotId,hidden:!!focusedDay&&focusedDay!==s.dayId||!!focusedSlot&&focusedSlot!==e.slotId,onSubmit:event=>{
                event.preventDefault();const data=new FormData(event.currentTarget);
                onReview({kind:'edit_program_prescription',prescriptionEdit:{weekId:week.id,dayId:s.dayId,slotId:e.slotId,
                    sets:Number(data.get('sets')),reps:[Number(data.get('repMin')),Number(data.get('repMax'))],rir:Number(data.get('rir')),
                    ...(bounds.methods.length>1?{method:String(data.get('method'))}:{})}});
            }},h('h3',null,planExerciseName(plan,e.exerciseId)),h('p',null,sessionName(s)+(e.reviewedPrescription?' · reviewed prescription':'')+' · engine-managed load progression'),
                field('sets','Working sets',e.sets,bounds.sets),field('repMin','Minimum reps',p.reps[0],bounds.reps),
                field('repMax','Maximum reps',p.reps[1],bounds.reps),field('rir','Target RIR',p.rir,bounds.rir),
                bounds.methods.length>1&&h('label',null,'Progression method',h(UiField,{as:'select',name:'method',defaultValue:p.progressionMethod,disabled:busy},
                    bounds.methods.map(method=>h('option',{key:method,value:method},label(method))))),
                action('Review prescription change',undefined,busy,'text',{type:'submit'}),
                methodControl);
        }));
}
function ProgramRestEditor({week,plan,busy,onReview,focusedDay=null,focusedSlot=null}){
    const continuousScope=continuousPersonalRestScope(plan,week);
    if(plan.customCatalogSnapshots&&(plan.continuous&&!continuousScope||plan.archivedBlocks?.length||plan.futureBlockIntent||!plan.constructionRecipe))
        return h('p',{'data-personal-rest-protected':true},'This personal program week retains its reviewed rest targets. Renewal boundaries and archived training need separate review.');
    const catalog=planCustomCatalog(plan,EXERCISES);
    const restEditable=(s,e)=>!!catalog&&programRestEditable(week,s,e,catalog,plan);
    return h('details',{'data-program-rest-editor':true},h(UiSummary,{variant:'disclosure'},'Edit programmed rest'),
        h('p',null,continuousScope?'Review rest for a saved personal exercise in this week only. The next week and Coach renewal are unchanged. Working sets, reps and effort stay unchanged.':'Review rest for an ordinary hypertrophy exercise in this week. Longer rest must still fit the saved session time. Working sets, reps and effort stay unchanged.'),
        focusedSlot&&!week.sessions.some(s=>s.dayId===focusedDay&&s.exercises.some(e=>e.slotId===focusedSlot&&restEditable(s,e)))&&h('p',{'data-program-slot-rest-protected':true},'This exercise retains its saved rest in the selected week.'),
        week.sessions.map(s=>h('div',{key:s.dayId,'data-program-editor-day':s.dayId,hidden:!!focusedDay&&focusedDay!==s.dayId},!focusedSlot&&h('h3',null,sessionName(s)),s.exercises.map(e=>{
            const p=e.prescription,reference=p.role==='hypertrophy_isolation'?90:p.role==='hypertrophy_compound'?150:null;
            const continuousSelection=continuousScope&&continuousPersonalRestSelection(week,s,e);
            if(!restEditable(s,e))return null;
            return h('form',{key:e.slotId,'data-program-rest-slot':e.slotId,'data-program-editor-slot':e.slotId,hidden:!!focusedSlot&&focusedSlot!==e.slotId,onSubmit:event=>{event.preventDefault();onReview({kind:'edit_program_rest',restEdit:{weekId:week.id,dayId:s.dayId,slotId:e.slotId,restSeconds:Number(new FormData(event.currentTarget).get('restSeconds'))}});}},
                h('label',null,planExerciseName(plan,e.exerciseId)+' · rest (seconds)',h(UiField,{name:'restSeconds',type:'number',min:reference,max:reference===90?180:300,step:1,required:true,defaultValue:p.restSeconds,disabled:busy})),
                action('Review rest change',undefined,busy,'text',{type:'submit'}),
                e.exerciseId.startsWith('custom:')&&p.restAdjustment&&(continuousSelection||e.reviewedPrescription?.progression==='engine'&&
                    personalAuthoredRestEditable(week,s,e,planCustomCatalog(plan,EXERCISES)))&&
                    action('Restore '+reference+'-second rest',()=>onReview({kind:'edit_program_rest',restEdit:{weekId:week.id,dayId:s.dayId,slotId:e.slotId,restSeconds:reference}}),busy,'text',{type:'button','data-program-rest-reset':true}));
        }))));
}
function LiveAdditionPanel({dashboard,review,busy,onReview,onAccept,onCancel,onClose}){
    const [selected,setSelected]=useState(''),[stockError,setStockError]=useState('');
    const option=dashboard.options[Number(selected)],scope=o=>[o.name,equipmentSetupLabel(o),attachmentDisplayLabel(o.attachmentId),...(o.deferredStock?['Confirm loads']:[])].join(' · ');
    const reviewRef=useRef(null);
    useEffect(()=>{if(review&&reviewRef.current){reviewRef.current.focus({preventScroll:true});reviewRef.current.scrollIntoView({block:'center',behavior:'instant'});}},[review]);
    return h(UiCard,{'data-live-addition-panel':true,className:'wpb-rewrite-card'},
        h('h3',null,'Add exercise to this workout'),
        h('p',null,dashboard.freestyle?'Add ordinary working sets to this unscheduled workout. Choose exact registered equipment.':'Extra work is recorded separately from your original program. Only exact saved equipment and an audited session are eligible.'),
        review?h('div',{'data-live-addition-review':true,ref:reviewRef,tabIndex:-1},
            h('p',null,(review.customCatalog?.entry.name??exerciseName(review.identity.exerciseId))+' · '+review.identity.gymId+' / '+review.identity.equipmentInstanceId+' / '+review.identity.attachmentId),
            h('p',null,review.choice.sets+' × '+review.choice.reps+' at '+(dashboard.freestyle&&review.choice.load===0?'bodyweight (0 added '+review.choice.unit+')':review.choice.load+' '+review.choice.unit)+' · '+review.choice.rir+' RIR'),
            h('p',null,dashboard.freestyle?'Workout working sets '+review.audit.beforeSets+' → '+review.audit.afterSets:'Weekly planned plus added working sets '+review.audit.beforeSets+' → '+review.audit.afterSets+' · estimated session '+Math.ceil(review.audit.beforeSeconds/60)+' → '+Math.ceil(review.audit.afterSeconds/60)+' min.'),
            review.manualStock&&h('p',{'data-freestyle-manual-confirmation':true},'This workout only: '+review.inventory.loads.join(', ')+' '+review.inventory.unit+'. Gym stock stays unchanged.'),
            h('p',null,'Manual addition. Actual records count; this is not an automatic progression exposure.'),
            action('Add reviewed exercise',onAccept,busy,'primary',{'data-live-addition-confirm':true}),action('Cancel addition review',onCancel,busy,'text')):
        dashboard.options.length?h('div',null,
            h('label',null,'Exercise and exact equipment',h(UiField,{as:'select','data-live-addition-option':true,value:selected,disabled:busy,onChange:e=>{setSelected(e.target.value);setStockError('');}},
                h('option',{value:''},'Select exercise'),dashboard.options.map((o,i)=>h('option',{key:JSON.stringify([o.exerciseId,o.equipmentInstanceId,o.attachmentId]),value:String(i)},scope(o))))),
            selected!==''&&option&&h('form',{key:selected,'data-live-addition-form':true,onSubmit:event=>{
                event.preventDefault();const data=new FormData(event.currentTarget);
                const manualInventory=freestyleManualStockFromForm(option,data);
                if(option.deferredStock&&!manualInventory){setStockError('Enter and confirm the available loads, then choose a working load.');return;}
                setStockError('');onReview({...Object.fromEntries(['exerciseId','gymId','equipmentInstanceId','attachmentId'].map(k=>[k,option[k]])),unit:manualInventory?.unit??option.unit,...(manualInventory?{manualInventory}:{}),
                    sets:Number(data.get('sets')),reps:Number(data.get('reps')),rir:Number(data.get('rir')),restSeconds:Number(data.get('restSeconds')),load:Number(data.get('load'))});
            }},
                option.priorActual?.status==='reference_ready'&&h('div',{'data-custom-prior-actual':option.priorActual.receiptId},
                    h('strong',null,'Last verified workout on this equipment'),
                    h('p',null,new Date(option.priorActual.completedAt).toLocaleDateString()+' · '+option.priorActual.sets.map(t=>t.load+' '+option.unit+' × '+t.reps+(t.rir===null?'':' @ '+t.rir+' RIR')).join(' · ')),
                    h('p',{className:'wpb-rewrite-support'},'Reference only. Choose an available load; no automatic increase or transfer to another machine.')),
                option.priorActual?.status==='unavailable'&&h('p',null,'Previous exact equipment history requires review. Choose a load manually.'),
                option.deferredStock?h(FreestyleManualStockFields,{option,busy}):h('label',null,dashboard.freestyle&&option.loads.length===1&&option.loads[0]===0?'External load (bodyweight)':'Load ('+option.unit+')',h(UiField,{as:'select',name:'load',defaultValue:'',required:true,disabled:busy},h('option',{value:''},'Choose saved load'),option.loads.map(n=>h('option',{key:n,value:String(n)},dashboard.freestyle&&n===0?'Bodyweight · 0 added '+option.unit:String(n))))),
                stockError&&h('p',{role:'alert'},stockError),
                ...(dashboard.freestyle?[['sets','Working sets',2,1,20],['reps','Reps',10,1,100],['rir','RIR',2,0,10],['restSeconds','Rest seconds',90,0,900]]:[['sets','Working sets',2,2,4],['reps','Reps',option.reps[0],...option.reps],['rir','RIR',option.rir,1,5],
                    ['restSeconds','Rest seconds',option.restSeconds,option.restSeconds,option.role==='hypertrophy_isolation'?180:300]]).map(([name,title,value,min,max])=>
                    h('label',{key:name},title,h(UiField,{name,type:'number',min,max,step:1,defaultValue:value,required:true,disabled:busy}))),
                action('Review exercise addition',undefined,busy,'primary',{type:'submit'}))):h('p',null,'No other eligible exercise has verified stock in this gym.'),
        action('Close exercise addition',onClose,busy,'text'));
}
function LiveRosterEditor({active,railRows,busy,onApply}){
    const [draft,setDraft]=useState(null),review=draft?.revision===active.revision?reviewLiveRosterOmission(active,draft.choice):null;
    return h('details',{'data-live-roster-editor':true},h('summary',null,'Skip or restore an exercise'),
        h('p',null,'Only entire unstarted ordinary exercises can be skipped here. Issued sets stay in the workout as skipped, not completed. Restore before finishing to perform them.'),
        review?.status==='live_roster_review'?h('div',{'data-live-roster-review':true},
            h('p',null,(review.action==='omit'?'Skip ':'Restore ')+railRows.find(r=>r.id===review.slotId)?.name+' · '+review.workingSets+' working sets'),
            action('Apply exercise change',()=>onApply(draft.choice),busy,'primary'),action('Cancel exercise change',()=>setDraft(null),busy,'text')):
            railRows.map(r=>{
                const omitted=active.rows.some(x=>x.identity.slotId===r.id&&x.manualRosterOmission),choice={slotId:r.id,action:omitted?'restore':'omit'};
                return h('div',{key:r.id,'data-live-roster-slot':r.id},h('p',null,r.name+(omitted?' · skipped':'')),
                    action(omitted?'Restore exercise':'Skip exercise',()=>setDraft({revision:active.revision,choice}),busy||reviewLiveRosterOmission(active,choice).status!=='live_roster_review','text',{'data-live-roster-action':choice.action}));
            }));
}
function ScopedPairSummary({active,group,names}){
    const members=group.optionIds;
    const counts=new Map(members.map(id=>[id,0]));
    const order=group.rowIds.map(id=>active.rows.find(row=>row.id===id)).filter(row=>row?.kind==='working').map(row=>{
        const slot=row.identity.slotId,n=(counts.get(slot)??0)+1;counts.set(slot,n);
        return String.fromCharCode(65+members.indexOf(slot))+n;
    });
    const remaining=group.rowIds.map(id=>active.rows.find(row=>row.id===id)).filter(row=>row?.kind==='working'&&row.status==='pending').length;
    return h('section',{className:'wpb-pair-summary','data-pair-summary':group.id,'aria-label':'Current exercise pair'},
        ...members.map((id,i)=>h('div',{className:'wpb-pair-summary-member',key:id},h('span',{'aria-hidden':true},String.fromCharCode(65+i)),h('strong',null,names.get(id)))),
        h('dl',null,h('dt',null,'Mode'),h('dd',{'data-pair-summary-mode':group.kind},group.kind==='superset'?'Alternate':'One after the other'),
            h('dt',null,'Order'),h('dd',{'data-pair-summary-order':true},order.join(' · ')),
            h('dt',null,'Rest'),h('dd',{'data-pair-summary-rest':true},group.schedule?'Transition '+group.schedule.transitionSeconds+' s · recovery A '+group.schedule.recoverySecondsA+' s · recovery B '+group.schedule.recoverySecondsB+' s':'Normal rest for each exercise'),
            h('dt',null,'Sets left'),h('dd',null,remaining)),
        group.rowIds.some(id=>active.rows.find(row=>row.id===id)?.status!=='pending')&&h('p',{role:'status'},'This pair has started. Completed sets and their rest history cannot be changed by unpairing.'));
}
function LiveSequenceEditor({active,railRows,busy,onApply,scopeSlot=null}){
    const [draft,setDraft]=useState(null),names=new Map(railRows.map(r=>[r.id,r.name]));
    const [partnerChoice,setPartnerChoice]=useState(''),[partnerMode,setPartnerMode]=useState('');
    const review=draft?.revision===active.revision?reviewLiveSequence(active,draft.choice,EXERCISES):null;
    const reviewRef=useRef(null);
    useEffect(()=>{if(review&&reviewRef.current){reviewRef.current.focus({preventScroll:true});reviewRef.current.scrollIntoView({block:'center',behavior:'instant'});}},[draft,active.revision]);
    return h('details',{'data-live-sequence-editor':true,...(scopeSlot?{open:true,'data-scoped-pair-editor':scopeSlot}:{})},h('summary',null,'Edit this workout’s exercise pairs'),
        !scopeSlot&&h('p',null,active.issuance.freestyle?'Sequential pairs finish all sets of A before B, with normal rest and unequal set counts. Changes apply to this workout only. Completed pairs can be saved. Alternating supersets require compatible isolation exercises, equal sets and verified loads (registered or confirmed for this workout). Confirm both stations are available before applying.':'Sequential pairs finish all sets of A before B, with normal rest. Compatible alternating supersets can retain different set counts, finishing any remaining sets with ordinary rest. Confirm both stations are available.'),
        review?.status==='live_sequence_review'?h('div',{'data-live-sequence-review':true,ref:reviewRef,tabIndex:-1},
            h('p',null,(review.action==='unpair_issued'?'Unpair for this workout: ':review.action==='undo_change'?'Undo pairing change: ':review.action==='undo_selection'?'Undo pairing and restore order: ':review.action==='select'?(review.kind==='superset'?'Alternating superset: ':'Sequential pair: '):review.action==='convert'?(review.kind==='superset'?'Convert to alternating superset: ':'Convert to sequential pair: '):review.action==='add'?'Sequential pair: ':review.action==='add_superset'?'Alternating superset: ':'Unpair: ')+(review.optionIds??review.group.optionIds).map(id=>names.get(id)).join(' → ')),
            !review.schedule&&!['remove','undo_selection','undo_change','unpair_issued'].includes(review.action)&&h('p',null,review.optionIds.map(id=>names.get(id)+' · '+active.rows.filter(r=>r.identity.slotId===id&&r.kind==='working').length+' working sets').join(' → ')+' · ordinary rest retained.'),
            review.plannedPairRetained&&h('p',null,'Your program and all prescribed sets stay the same. Only this workout returns to normal individual rest.'),
            review.afterSlots&&h('p',{'data-pair-order-review':true},'Workout order: '+review.afterSlots.map(id=>names.get(id)).join(' → ')),
            review.schedule&&active.issuance.freestyle&&review.optionIds?.some(id=>active.issuance.freestyle.inventory.find(i=>i.slotId===id)?.manualStock)&&h('p',{'data-superset-local-stock':true},'Confirmed loads apply only to this workout. Saving the superset will not save the stock confirmation.'),
            review.schedule&&h('p',{'data-superset-rounds':review.schedule.rounds},review.schedule.kind==='unequal_live_v1'?review.schedule.rounds+' alternating rounds · '+review.schedule.setsA+' + '+review.schedule.setsB+' sets · '+review.schedule.tailSets+' extra '+review.schedule.tailMember+' sets with normal rest':review.schedule.rounds+' rounds · '+review.schedule.rounds+' sets per exercise'),
            review.schedule&&h('p',null,active.issuance.freestyle?'Confirm both stations are available. Recovery uses actual completion times; 30s per set is an estimate only. ':null,'Transition '+review.schedule.transitionSeconds+' s · recovery A '+review.schedule.recoverySecondsA+' s · recovery B '+review.schedule.recoverySecondsB+' s. Original working targets stay unchanged.'),
            action(review.action==='unpair_issued'?'Unpair this workout':review.action==='undo_change'?'Undo pair change':review.action==='undo_selection'?'Undo pair selection':review.action==='select'?'Apply selected pair':review.action==='convert'?'Apply pair conversion':active.issuance.freestyle&&review.action==='add_superset'?'Apply alternating superset':'Apply sequential pair change',()=>onApply(draft.choice),busy,'primary',{'data-live-sequence-confirm':true}),
            action(['select','undo_selection','undo_change'].includes(review.action)?'Cancel pair selection':review.action==='convert'?'Cancel pair conversion':active.issuance.freestyle&&review.action==='add_superset'?'Cancel superset review':'Cancel sequential pair change',()=>setDraft(null),busy,'text')):
            railRows.filter(r=>!scopeSlot||scopeSlot===r.id).map(r=>{
                const options=reviewLivePairOptions(active,{slotId:r.id,expectedRevision:active.revision,includePartners:!!scopeSlot},EXERCISES);
                const group=options.group,findOption=action=>options.options?.find(o=>o.choice.action===action);
                const add=findOption('add'),remove=findOption('remove'),superset=findOption('add_superset'),convert=findOption('convert'),undo=findOption('undo_selection'),undoChange=findOption('undo_change'),unpairIssued=findOption('unpair_issued');
                const partners=options.partners;
                const eligible=p=>p.options.some(o=>o.review.status==='live_sequence_review');
                const chosenPartner=partners.find(p=>p.partnerSlotId===partnerChoice&&eligible(p));
                const selected=chosenPartner?.options.find(o=>o.choice.kind===partnerMode&&o.review.status==='live_sequence_review');
                const sets=id=>active.rows.filter(row=>row.identity.slotId===id&&row.kind==='working').length;
                const reason=o=>o.review.status==='live_sequence_review'?'Available':label(o.review.reason);
                return h('div',{key:r.id,'data-live-sequence-slot':r.id},h('p',{className:scopeSlot?'wpb-pair-current':undefined},r.name+(group?' · '+label(group.kind):''),scopeSlot&&h('small',null,active.rows.filter(row=>row.identity.slotId===r.id&&row.kind==='working'&&row.status==='pending').length+' sets left')),
                    undoChange?.review.status==='live_sequence_review'&&action('Undo last pair change',()=>setDraft({revision:active.revision,choice:undoChange.choice}),busy,'text',{'data-live-pair-change-undo':true}),
                    !group?h('div',null,!scopeSlot&&action('Pair with next exercise',()=>setDraft({revision:active.revision,choice:{slotId:r.id,action:'add'}}),
                        busy||add?.review.status!=='live_sequence_review','text',{'data-live-sequence-add':true}),
                        !scopeSlot&&action('Superset with next exercise',()=>setDraft({revision:active.revision,choice:{slotId:r.id,action:'add_superset'}}),
                            busy||superset?.review.status!=='live_sequence_review','text',{'data-live-superset-add':true}),
                        scopeSlot&&h('div',{'data-pair-partner-step':true},h('label',null,'Choose a partner',
                            h('select',{'data-live-partner-choice':true,value:chosenPartner?partnerChoice:'',disabled:busy,onChange:e=>{setPartnerChoice(e.target.value);setPartnerMode('');}},
                                h('option',{value:''},'Select exercise'),
                                partners.map(p=>h('option',{key:p.partnerSlotId,value:p.partnerSlotId,disabled:!eligible(p)},names.get(p.partnerSlotId)+' · '+sets(p.partnerSlotId)+' sets'+(eligible(p)?'':' · unavailable'))))),
                            !partners.some(eligible)&&h('p',{role:'status'},'No compatible partner. You can add an exercise from today’s lineup.'),
                            partners.filter(p=>!eligible(p)).map(p=>h('p',{key:p.partnerSlotId,className:'wpb-rewrite-support','data-pair-refused-partner':p.partnerSlotId},names.get(p.partnerSlotId)+' — '+p.options.map(o=>(o.choice.kind==='superset'?'Alternate: ':'Sequential: ')+reason(o)).join(' · '))),
                            chosenPartner&&h('fieldset',{'data-live-pair-mode':true},
                                h('legend',null,'Choose pairing mode'),
                                h('p',{className:'wpb-pair-members'},h('strong',null,r.name+' + '+names.get(chosenPartner.partnerSlotId)),h('small',null,sets(r.id)+' sets + '+sets(chosenPartner.partnerSlotId)+' sets')),
                                ...chosenPartner.options.slice().reverse().map(o=>h('label',{key:o.choice.kind,className:'wpb-pair-mode-option','data-pair-mode-available':o.review.status==='live_sequence_review'}, 
                                    h('input',{type:'radio',name:'live-pair-mode',value:o.choice.kind,checked:partnerMode===o.choice.kind,disabled:busy||o.review.status!=='live_sequence_review',onChange:()=>setPartnerMode(o.choice.kind)}),
                                    h('span',null,h('strong',null,o.choice.kind==='superset'?'Alternate':'One after the other'),
                                    h('small',null,o.review.status!=='live_sequence_review'?reason(o):o.choice.kind==='superset'?'Alternate compatible sets; any remaining sets use normal rest. Exact timing is shown in review.':'Finish all sets of the first exercise, then the second. Ordinary rest retained.')))),
                                sets(r.id)!==sets(chosenPartner.partnerSlotId)&&!chosenPartner.options.some(o=>o.choice.kind==='superset'&&o.review.status==='live_sequence_review')&&h('p',{className:'wpb-pair-constraint',role:'status'},active.issuance.freestyle?'Freestyle alternating pairs currently require equal set counts. One after the other keeps both exercises’ sets and rest when available.':'This combination cannot alternate safely under the current workout rules. One after the other keeps both exercises’ prescribed sets and rest when available.'),
                                h('p',{className:'wpb-rewrite-support'},'Nothing is preselected. Choose a mode to review.')),
                            action('Review selected pair',()=>setDraft({revision:active.revision,choice:selected.choice}),busy||!selected,'tonal',{'data-live-partner-review':true}))):
                        h(Fragment,null,scopeSlot&&h(ScopedPairSummary,{active,group,names}),unpairIssued?.review.status==='live_sequence_review'&&action('Unpair this workout',()=>setDraft({revision:active.revision,choice:unpairIssued.choice}),busy,'text',{'data-live-issued-unpair':true}),action('Unpair exercises',()=>setDraft({revision:active.revision,choice:remove.choice}),
                            busy||remove?.review.status!=='live_sequence_review','text',{'data-live-sequence-remove':true,hidden:!!scopeSlot&&unpairIssued?.review.status==='live_sequence_review'}),
                            action(group.kind==='superset'?'Convert to sequential pair':'Convert to superset',()=>setDraft({revision:active.revision,choice:convert.choice}),
                                busy||convert?.review.status!=='live_sequence_review','text',{'data-live-sequence-convert':true}),
                            undo?.review.status==='live_sequence_review'&&action('Undo pair selection',()=>setDraft({revision:active.revision,choice:undo.choice}),busy,'text',{'data-live-partner-undo':true})));
            }));
}
function LiveExerciseOrder({active,railRows,busy,onApply,onSelect,onPair,selectedIndex}){
    const [open,setOpen]=useState(false),[draft,setDraft]=useState(null);
    const current=draft?.revision===active.revision?reviewLiveExerciseOrder(active,draft.choice):null;
    const names=new Map(railRows.map(r=>[r.id,r.name]));
    const close=()=>{setOpen(false);setDraft(null);};
    return h('div',{className:'wpb-m3-exercise-position-wrap'},
        h('button',{type:'button',className:'hit wpb-workout-exercise-link','data-workout-lineup-trigger':true,
            'aria-label':'Show today’s exercises and reorder','aria-expanded':open,'aria-haspopup':'dialog',disabled:busy,onClick:()=>setOpen(true)},
            'Exercise '+(selectedIndex+1)+' of '+railRows.length),
        open&&h(SessionChoiceDialog,{title:'Today’s exercises',onClose:close,className:'wpb-m3-workout-lineup-dialog'},
            h('div',{'data-live-exercise-order':true},
                h('p',{className:'wpb-rewrite-support'},'Move adjacent unstarted isolation exercises. The saved program, working prescriptions and completed sets are unchanged.'),
                current?.status==='live_exercise_order_review'?h('div',{'data-live-order-review':true},
                    h('p',null,'Before: '+current.before.map(id=>names.get(id)).join(' → ')),
                    h('p',null,'After: '+current.after.map(id=>names.get(id)).join(' → ')),
                    action('Apply workout order',()=>onApply(draft.choice),busy,'primary'),
                    action('Cancel workout order',()=>setDraft(null),busy,'text')):
                    h('div',{className:'wpb-m3-lineup-list'},railRows.map((r,index)=>{
                        const group=active.executionGroups?.find(g=>g.optionIds.includes(r.id));
                        const pairMode=group?.kind==='superset'?'Alternating superset':group?.kind==='ordered_sequence'?'Sequential pair':null;
                        const partner=group?.optionIds.filter(id=>id!==r.id).map(id=>names.get(id)).filter(Boolean).join(', ');
                        const pairEditable=!!onPair&&hasLivePairOption(active,r.id,EXERCISES);
                        return h('div',{key:r.id,'data-live-order-slot':r.id,'data-lineup-pair-mode':pairMode??undefined,className:'wpb-m3-lineup-entry'},
                        h(UiAction,{variant:'text',disabled:busy,'data-workout-lineup-select':true,'aria-current':index===selectedIndex?'step':undefined,
                            onClick:()=>{close();onSelect(index);}},h('strong',null,(index+1)+'. '+r.name),h('small',null,r.completedSets+' / '+r.workingSets+' sets'),
                            pairMode&&h('small',{'data-lineup-pair-summary':true},pairMode+(partner?' · '+partner:''))),
                        [-1,1].map(direction=>h(UiAction,{key:direction,variant:'tonal','data-icon-only':true,
                            onClick:()=>setDraft({revision:active.revision,choice:{slotId:r.id,direction}}),
                            disabled:busy||reviewLiveExerciseOrder(active,{slotId:r.id,direction}).status!=='live_exercise_order_review',
                            'aria-label':(direction===-1?'Move earlier: ':'Move later: ')+r.name,
                            title:direction===-1?'Move earlier':'Move later','data-live-order-direction':direction},
                            h(direction===-1?ChevronUp:ChevronDown,{size:20,'aria-hidden':true}))),
                        pairEditable&&action(group?'Edit pair':'Pair with next exercise',()=>{close();onPair(r.id);},busy,'text',{'data-lineup-pair-action':r.id,'aria-label':(group?'Edit pair: ':'Pair with next exercise: ')+r.name,style:{gridColumn:'1 / -1',justifySelf:'start',minHeight:48}}));})))));
}
function ManualWarmupPanel({context,stock,busy,onChange,onClose}){
    const {first,added}=context,slotId=first.identity.slotId;
    const lighter=stock?.unit===first.target.unit?loadAtOrBelow(stock.loads,loadHundredths(first.target.load)-1):null;
    const [issue,setIssue]=useState('');
    const submit=e=>{
        e.preventDefault();const f=new FormData(e.currentTarget),load=Number(f.get('warmupLoad'));
        if(!stock?.loads.includes(loadHundredths(load))||load<=0||load>=first.target.load){setIssue('Choose an available weight lighter than your first working set.');return;}
        setIssue('');onChange({slotId,action:'add',target:{load,reps:Number(f.get('warmupReps')),rir:null,unit:first.target.unit,restSeconds:Number(f.get('warmupRest'))}});
    };
    return h(UiCard,{'data-manual-warmup-panel':slotId,className:'wpb-rewrite-card'},
        h('h3',null,'Warm-up sets'),
        h('p',null,'Optional preparatory work only. Added rows do not change your working-set prescription or future program. Saved Freestyle routines retain working sets only. Only an unperformed added warm-up can be removed here.'),
        added.map(r=>h('div',{key:r.id},h('p',null,target(r.target)+' · '+label(r.status)),
            r.status==='pending'&&action('Remove added warm-up',()=>onChange({slotId,action:'remove',rowId:r.id}),busy,'text',{'data-remove-added-warmup':r.id}))),
        lighter!==null&&lighter>0&&added.length<5?h('form',{'data-manual-warmup-form':true,onSubmit:submit,key:added.length},
            h('label',null,'Warm-up load ('+first.target.unit+')',h(UiField,{name:'warmupLoad',type:'number',min:0.01,max:first.target.load-0.01,step:'0.01',defaultValue:lighter/100,required:true,disabled:busy})),
            h('label',null,'Reps',h(UiField,{name:'warmupReps',type:'number',min:1,max:30,step:1,defaultValue:5,required:true,disabled:busy})),
            h('label',null,'Rest (seconds)',h(UiField,{name:'warmupRest',type:'number',min:0,max:900,step:1,defaultValue:60,required:true,disabled:busy})),
            issue&&h('p',{role:'alert'},issue),action('Add reviewed warm-up',undefined,busy,'primary',{type:'submit'})):
            h('p',null,'No further lighter verified load or added-row capacity available.'),
        action('Close warm-up editor',onClose,busy,'text'));
}
function LevelRemainingSheet({active,slotId,stock,drafts=[],busy,onClose,onApply}){
    const rows=active.rows.filter(r=>r.identity.slotId===slotId&&r.kind==='working');
    const pending=rows.filter(r=>r.status==='pending'),first=pending[0],unit=first?.target.unit;
    const [value,setValue]=useState(()=>String(first?.target.load??''));
    const [averageSelected,setAverageSelected]=useState(true);
    const average=reviewAverageWorkingDrafts(active,{slotId,stock,expectedRevision:active.revision,drafts});
    const averageReady=average.status==='average_working_draft_review';
    const visibleValue=averageSelected&&averageReady?String(average.load):value;
    const load=visibleValue.trim()===''?null:Number(visibleValue),n=loadHundredths(load);
    const review=averageSelected?average:reviewRemainingWorkingLoad(active,{slotId,load,stock,expectedRevision:active.revision});
    const ready=review.status==='remaining_working_load_review'||review.status==='average_working_draft_review';
    const presets=remainingWorkingLoadPresets(active,slotId,stock).filter(p=>p.id!=='average');
    presets.unshift({id:'average',label:'Average load',load:averageReady?average.load:null,available:averageReady});
    const bump=direction=>{
        if(n===null||!stock?.loads?.length)return;
        const next=direction>0?nextLoadAbove(stock.loads,n):loadAtOrBelow(stock.loads,n-1);
        if(next!==null){setAverageSelected(false);setValue(String(next/100));}
    };
    return h(SessionChoiceDialog,{title:'Level remaining sets',onClose,className:'wpb-level-dialog'},
        h('div',{'data-level-review':slotId},
            h('p',{className:'wpb-rewrite-support'},exerciseName(first?.identity.exerciseId??rows[0]?.identity.exerciseId)),
            h('div',{className:'wpb-m3-draft-fills'},presets.map(({id,label,load:weight,available})=>{
                const selected=id==='average'?averageSelected:!averageSelected&&load===weight;
                return h(UiAction,{key:id,variant:selected?'primary':'tonal',
                    disabled:busy||!available,onClick:()=>{setAverageSelected(id==='average');setValue(String(weight));},'aria-pressed':selected,'data-level-preset':label},label+(weight===null?'':' · '+weight));
            })),
            h('div',{className:'wpb-level-weight'},h('label',null,'Load for remaining sets ('+(unit??'')+')',
                h(UiField,{type:'number',inputMode:'decimal',min:0,step:'0.01',value:visibleValue,onChange:e=>{setAverageSelected(false);setValue(e.target.value);},disabled:busy,'data-level-load':true})),
                action('−',()=>bump(-1),busy||n===null,'tonal',{'aria-label':'Decrease level weight'}),
                action('+',()=>bump(1),busy||n===null,'tonal',{'aria-label':'Increase level weight'})),
            h('div',{className:'wpb-level-rows'},pending.map(r=>h('div',{key:r.id,'data-level-row':r.id},
                h('strong',null,'Set '+r.position),h('span',null,r.target.load+' → '+(ready?review.load:r.target.load)+' '+r.target.unit),
                averageSelected&&averageReady&&h('span',{'data-level-rep-draft':r.id},'Rep entry: '+(drafts.find(d=>d.rowId===r.id)?.reps??r.levelDraft?.reps??r.target.reps)+' → '+average.reps)))),
            h('p',{className:'wpb-rewrite-support'},averageSelected?'Average uses positive entered working loads and reps, including drafts, rounded to available equipment. Average fills your unlogged rep entries. Prescribed reps, RIR and rest stay the same. Logged sets, warm-ups and amplifiers are untouched.':'Only eligible unlogged working sets change. Prescribed reps, RIR and rest stay the same. A changed weight replaces a previous average rep entry. Logged sets, warm-ups and amplifiers are untouched.'),
            !ready&&h('p',{role:'status'},review.reason==='LEVEL_UNCHANGED'?'Choose a different weight to change the remaining sets.':review.reason==='LEVEL_REQUIRES_EXACT_STOCK'?'Choose an available weight on this equipment.':'These sets need a separate review. Nothing will change.'),
            action('Level '+pending.length+' sets',()=>onApply(review),busy||!ready,'primary',{'data-level-apply':true}),
            action('Cancel',onClose,busy,'text')));
}
function PendingTargetEditor({row,stock,busy,onSave}){
    const [open,setOpen]=useState(false);
    const [issue,setIssue]=useState('');
    const close=()=>{setOpen(false);setIssue('');};
    const submit=event=>{
        event.preventDefault();const f=new FormData(event.currentTarget);
        const q={load:Number(f.get('targetLoad')),reps:Number(f.get('targetReps')),rir:f.get('targetRir')===''?null:Number(f.get('targetRir')),
            restSeconds:Number(f.get('targetRest')),unit:row.target.unit};
        if(!stock.loads.includes(loadHundredths(q.load))){setIssue('Choose a weight available on this exact equipment.');return;}
        if(['load','reps','rir','restSeconds','unit'].every(k=>row.target[k]===q[k])){setIssue('Change at least one target.');return;}
        setIssue('');onSave(row.id,q); // Keep the draft on refusal; a committed target remounts this editor.
    };
    return h('div',{'data-pending-target-editor':row.id},
        !open?action('Edit set target',()=>setOpen(true),busy,'text'):
            h('form',{'data-pending-target-form':row.id,className:'wpb-rewrite-card',onSubmit:submit},
                h('p',null,'Original prescription: '+target(row.issuedTarget)+' · '+row.issuedTarget.restSeconds+'s rest.'),
                h('p',null,'Change only this pending set. The original prescription and saved program stay unchanged. Manual targets are not treated as ordinary progression evidence.'),
                h('label',null,'Target load ('+row.target.unit+')',h(UiField,{type:'number',name:'targetLoad',min:0,max:5000,step:'0.01',required:true,defaultValue:row.target.load,disabled:busy})),
                h('label',null,'Target reps',h(UiField,{type:'number',name:'targetReps',min:1,max:100,step:1,required:true,defaultValue:row.target.reps,disabled:busy})),
                h('label',null,'Target RIR (optional)',h(UiField,{type:'number',name:'targetRir',min:0,max:10,step:1,defaultValue:row.target.rir??'',disabled:busy})),
                h('label',null,'Rest after set (seconds)',h(UiField,{type:'number',name:'targetRest',min:0,max:900,step:1,required:true,defaultValue:row.target.restSeconds,disabled:busy})),
                issue&&h('p',{role:'alert'},issue),
                action('Apply manual set target',undefined,busy,'primary',{type:'submit'}),
                action('Cancel target edit',close,busy,'text',{type:'button'})));
}
export function InlineWorkoutPlateStrip({inventory,unit,draftLoad,busy,onOpen,rowId}){
    const parsed=readLoadingNumber(draftLoad,{max:5000});
    const review=useMemo(()=>inventory?.unit===unit&&parsed.status==='valid'?reviewPlateLoading(inventory,parsed.value):null,
        [inventory,unit,parsed.status,parsed.value]);
    const valid=review?.status==='plate_loading_review',lower=valid?review.atOrBelow:null;
    const status=!inventory?'unavailable':parsed.status!=='valid'?parsed.status:!valid?'invalid':!lower?'below_bar':review.exact?'exact':'closest';
    const plates=lower?.perSide??[];
    return h(UiAction,{type:'button',variant:'tonal',disabled:busy,className:'wpb-m3-set-plate-action wpb-workout-plate-strip',
        'data-set-plate-calculator':rowId,'data-inline-plate-status':status,'data-inline-plate-load':lower?.total,
        onClick:onOpen},
        h('span',{className:'wpb-m3-plate-heading'},h(Dumbbell,{size:18,'aria-hidden':true}),h('strong',null,'Plate calculator'),h(ChevronRight,{size:18,'aria-hidden':true})),
        valid&&lower?h('span',{className:'wpb-m3-plate-summary'},
            h('span',null,review.barWeight+' '+unit+' bar · '+(plates.length?plates.map(p=>p.count+'×'+p.weight).join(' + ')+' per side':'empty bar')),
            plates.length>0&&h('span',{className:'wpb-m3-inline-sleeve','aria-hidden':true},plates.map(p=>h('span',{key:p.weight,'data-inline-plate':p.weight,'data-plate-count':p.count,
                style:{'--pi-inline-plate-size':Math.round(14+16*p.weight/Math.max(...plates.map(x=>x.weight)))+'px'}},p.count>1?p.count+'×'+p.weight:p.weight))),
            h('span',null,review.exact?'Exact · '+lower.total+' '+unit:'Closest below · '+lower.total+' '+unit+(review.nextAbove?' · Next '+review.nextAbove.total+' '+unit:''))):
            h('span',{className:'wpb-m3-plate-summary'},status==='unavailable'?'Verified physical plate inventory required.':status==='below_bar'?'Below the verified '+review.barWeight+' '+unit+' empty bar.':'Enter a valid weight to see the loading breakdown.'));
}
function AmplifierReviewDialog({review,exercise,remaining,busy,retry,onAccept,onClose}){
    const hold=review.status==='manual_amplifier_hold_review',expired=!hold&&remaining!==null&&remaining<0;
    const title=hold?'Keep straight sets for recovery?':review.protocol.type==='drop_set'?'Start drop set?':review.protocol.type==='lengthened_partials'?'Start lengthened partials?':'Start myo reps?';
    const expiredMessage='The 30-second window has closed. Your working sets are saved.';
    return h(SessionChoiceDialog,{title,onClose,className:'wpb-amplifier-review'},
        h('div',hold?{'data-manual-amplifier-hold-review':true}:{'data-manual-amplifier-review':review.protocol.type},
            h('strong',null,exercise),
            hold?h('div',null,
                h('p',null,'Extra work is paused after an earlier adverse response on this equipment. Recording today’s straight sets adds no extra work and locks these sets against edits.'),
                h('p',null,'After finishing, report fatigue and discomfort. Returning to extra work requires two consecutive comparable workouts with feedback showing you tolerated the sets.')):
            h('div',null,
                review.reentry&&h('p',{'data-manual-amplifier-reentry':true},'You reported tolerating straight sets in two consecutive comparable workouts. You can keep straight sets or choose to add the stages below.'),
                h('p',null,'Based on your final working set. Your saved program stays unchanged.'),
                review.protocol.type==='lengthened_partials'&&h('p',null,'Use only the controlled lengthened portion of the movement. Do not force a deeper stretch. Stop if pain or technique breakdown occurs.'),
                h('ol',null,review.stages.map(stage=>h('li',{key:stage.stage},
                    h('strong',null,stage.load+' '+stage.unit+' × '+stage.reps.join('–')+' reps'),
                    h('span',null,stage.restBeforeSeconds===0?'No prescribed rest before this stage':stage.restBeforeSeconds+'s rest before')))),
                h('p',null,review.protocol.extraSeconds+' seconds added · '+review.audit.extraFatigueSetUnits+' extra fatigue units'),
                !retry&&(expired?h('p',{role:'status','data-amplifier-expired':true},expiredMessage):
                    h('p',{role:'timer','data-amplifier-seconds':remaining},remaining===null?'Confirm within 30 seconds of your final set.':
                        remaining===0?'Confirmation window closing now.':Math.ceil(remaining/1000)+'s left to confirm after your last set.'))),
            retry&&h('p',{role:'status'},'Save unconfirmed. Retry the same request to check whether it was recorded.'),
            h('div',{className:'wpb-amplifier-actions'},
                action(retry?'Retry save':hold?'Record straight exposure':'Start reviewed amplifier',onAccept,busy||expired&&!retry,'primary'),
                action('Cancel amplifier',onClose,busy,'text'))));
}
function WorkoutRow({row,bestSet=null,effort=null,effortFrame=null,busy,onEvent,onEditTarget,targetEditable=false,activeRow=false,last=null,previous=null,showLast=false,lastLimited=false,groupBlocked=false,extensionBlocked=false,editBlocked=false,undoBlocked=false,baseActual=null,palette,actualStock,onPlate=null}){
    const optionsId=useId(),activeOptionsId=useId();
    const [optionsOpen,setOptionsOpen]=useState(false);
    const [compactOpen,setCompactOpen]=useState(false),compactForm=useRef(null);
    const entryDefault=row.actual??(row.levelDraft?{...row.target,load:row.levelDraft.load,reps:row.levelDraft.reps}:row.target);
    const loadFormKey=JSON.stringify([row.status,row.actual??row.target,row.levelDraft??null]);
    const [repDraft,setRepDraft]=useState(null);
    const [plateDraft,setPlateDraft]=useState(null);
    const draftLoad=plateDraft?.key===loadFormKey?plateDraft.value:String(entryDefault.load??'');
    const draftReps=repDraft?.key===loadFormKey?repDraft.value:String(entryDefault.reps);
    const review=reviewDraftSetEffort(effort,{...effortFrame,rowId:row.id,load:Number(draftLoad),reps:Number(draftReps)});
    const estimate=review.status==='estimated'?review:null;
    const done=row.status==='performed',editable=row.status==='pending'&&!groupBlocked&&!extensionBlocked||done&&row.kind!=='extension'&&!editBlocked;
    const rowName=row.kind==='extension'?label(row.techniqueType)+' stage '+row.stage:row.kind==='warmup'?'Warm-up':'Set '+(row.position??'');
    const rowNumber=row.kind==='warmup'?'W':row.kind==='extension'?'+'+row.stage:row.position;
    const displayed=showLast&&row.kind==='working'?last?.actual:row.target;
    const fillDraft=(event,source)=>{
        const form=event.currentTarget.closest('form');
        if(!form||!source||source.unit!==row.target.unit)return;
        for(const key of ['load','reps']){
            const input=form.elements.namedItem(key);
            if(input&&!input.disabled&&!input.readOnly){input.value=String(source[key]??'');input.dispatchEvent(new Event('input',{bubbles:true}));}
        }
    };
    const actualFlags=[['pain','Pain during set'],['techniqueBreakdown','Technique breakdown'],['interrupted','Interrupted set'],['nonComparable','Not comparable to normal training']];
    // The short-height view is an alternate presentation of the same form,
    // never a second draft or a separate logging command.
    const compactEligible=row.kind==='working'&&!row.target.repBridge&&!row.manualSupplementalSet&&!row.omissionReason;
    const compactValue=done?row.actual:showLast&&last?.actual?last.actual:{load:draftLoad,reps:draftReps,unit:row.target.unit};
    const compactStatus=done?(row.actual.rir===null?'RIR ?':'RIR '+row.actual.rir):row.status==='skipped'?'Skipped':groupBlocked||extensionBlocked?'Waiting':activeRow?'Current set':'Pending';
    const logCompact=()=>{
        const form=compactForm.current;
        if(!form||!form.checkValidity()){setCompactOpen(true);return;}
        form.requestSubmit();
    };
    // Time-limited omissions remain individual immutable issued rows,
    // but do not need editable-row controls or an unusable undo button.
    if(row.kind==='working'&&row.status==='skipped'&&row.omissionReason==='TIME_LIMIT')
        return h('section',{'data-row-id':row.id,'data-row-kind':row.kind,'data-row-status':row.status,'data-target-owner':row.target.owner,'data-target-reps':row.target.reps,'data-active':'0','data-done':'0','data-time-limit-omission':true,className:'wpb-rewrite-logger-row wpb-m3-time-omitted'},
            h('div',{className:'wpb-m3-omitted-line'},
                h('strong',null,rowName),
                h('span',{'data-target':true},target(row.target)),
                h('span',{className:'wpb-m3-omission-label'},'Omitted for time')));
    return h('section',{'data-row-id':row.id,'data-row-kind':row.kind,'data-row-status':row.status,'data-target-owner':row.target.owner,'data-target-reps':row.target.reps,'data-active':activeRow?'1':'0','data-done':done?'1':'0','data-best-estimated-1rm':bestSet?.value,'data-compact-row':compactEligible?'true':undefined,'data-compact-open':compactOpen?'true':'false',className:'wpb-rewrite-logger-row'},
        compactEligible&&h('div',{className:'wpb-compact-set-line'},
            h('button',{type:'button',className:'wpb-compact-set-summary','aria-label':rowName+' · '+compactStatus+' · '+(compactOpen?'Close set details':'Open set details'),'aria-expanded':compactOpen,onClick:()=>setCompactOpen(v=>!v),disabled:busy},
                h('span',{className:'wpb-compact-set-number'},rowNumber),
                h('span',{className:'wpb-compact-set-value'},h('strong',null,(compactValue.load===null||compactValue.load===''?'—':compactValue.load+' '+compactValue.unit)+' × '+compactValue.reps),
                    h('small',null,(showLast&&!done&&last?.actual?'Last · ':row.target.owner==='manual'?'Manual · ':'')+compactStatus+(bestSet?' · Best today':''))),
                done&&h(Check,{size:18,'aria-hidden':true})),
            activeRow&&!done&&editable&&!showLast&&h(UiAction,{type:'button',variant:'primary',disabled:busy,className:'wpb-compact-log','data-compact-log':row.id,onClick:logCompact,'aria-label':'Log '+rowName},'Log')),
        h('h3',{className:editable&&row.kind!=='extension'?'wpb-m3-visually-hidden':'wpb-rewrite-logger-row-title'},rowName),
        row.kind==='extension'&&h('p',{'data-extension-protocol':true},'Optional extension · '+row.target.repRange.join('–')+' reps · '+label(row.target.rangeOfMotion)+' · '+(row.restBeforeSeconds===0?'No prescribed rest before this stage':row.restBeforeSeconds+'s rest before this stage')+'. '+(row.target.rangeOfMotion==='lengthened_partial'?'Use only the controlled lengthened portion of the movement. Do not force a deeper stretch. ':'')+'Stop if pain or technique breakdown occurs.'),
        row.kind==='extension'&&baseActual&&h('p',{'data-extension-base':true},'Based on final actual working set: '+target(baseActual)+'.'),
        row.extensionResolution&&h('p',{'data-extension-resolution':true},'Amplifier: '+label(row.extensionResolution)),
        row.stopReason&&h('p',null,label(row.stopReason)),
        h('p',{'data-target':true,hidden:showLast&&row.kind==='working',className:editable?'wpb-m3-visually-hidden':undefined},target(row.target)),
        row.target.repBridge&&h('div',{'data-rep-bridge':row.target.repBridge.kind},
            h('p',null,({
                build_above_range:'Build extra reps before the next available load',
                enter_below_range:'Enter the heavier load below the usual rep range',
                rebuild_into_range:'Build reps back toward the usual range',
                capacity_supported_increment:'Increase load within measured capacity'
            })[row.target.repBridge.kind]??'Reviewed rep-range adjustment'),
            h('p',null,'Temporary target: '+row.target.reps+' reps · Usual range: '+row.target.repBridge.nominalReps.join('–')+
                ' · Keep '+row.target.rir+' RIR. Log actual performance.')),
        showLast&&row.kind==='working'&&h('p',{'data-last-performance':true},last?
            'Last · '+target(last.actual)+' · '+new Date(last.finishedAt).toLocaleDateString()+
                (last.actual.pain?' · pain reported':''):'No verified matching previous set'+(lastLimited?' in reviewed history':'')),
        previous&&h('p',{'data-previous-set-rir':true,className:'wpb-rewrite-support'},'Previous set RIR: '+(previous.actual.rir??'Not recorded')),
        row.target.owner==='manual'&&h(UiTag,null,'Manual target'),
        row.status!=='pending'&&h(UiTag,null,row.omissionReason==='TIME_LIMIT'?'Omitted for time':label(row.status)),
        done&&h('p',{'data-actual':true},'Actual: '+target(row.actual)),
        bestSet&&h('p',{className:'wpb-m3-best-set-label','data-best-set-label':true},'★ Best today · Estimated 1RM '+(bestSet.value/100).toLocaleString(undefined,{maximumFractionDigits:2})+' '+bestSet.unit),
        groupBlocked&&h('p',{'data-group-order-blocked':true},'Complete or skip the next set in the exercise sequence first.'),
        extensionBlocked&&h('p',{'data-extension-order-blocked':true},'Complete or stop the current amplifier stage first.'),
        editBlocked&&done&&h('p',null,'This set is locked by your recorded review.'),
        editable&&h('form',{key:loadFormKey,ref:compactForm,onInput:event=>{
            if(event.target?.name==='reps')setRepDraft({key:loadFormKey,value:event.target.value});
            if(event.target?.name==='load')setPlateDraft({key:loadFormKey,value:event.target.value});
        },onSubmit:event=>{
            event.preventDefault();
            const f=new FormData(event.currentTarget),load=f.get('load'),reps=f.get('reps'),rir=f.get('rir');
            if(load===null||load===''||reps===null||reps==='')return;
            const actual={...(done?row.actual:{}),load:Number(load),reps:Number(reps),
                rir:rir===''?null:Number(rir),unit:row.target.unit};
            if(actual.rir===null)delete actual.rirSource;
            else if(f.get('rirSource')==='reported')actual.rirSource='reported';
            else if(!done||actual.load!==row.actual.load||actual.reps!==row.actual.reps||actual.rir!==row.actual.rir)actual.rirSource='prefilled';
            for(const [key] of actualFlags){if(f.has(key))actual[key]=true;else delete actual[key];}
            onEvent(done?'edit_actual':'complete',row.id,actual);
        }},
        h(OriginalSetControls,{expressive:true,className:'wpb-rewrite-set-inputs'},
            action(h('span',{className:'wpb-m3-set-number'},rowNumber,h(ChevronDown,{size:12,'aria-hidden':true})),()=>setOptionsOpen(value=>!value),busy,'text',{className:'mono wpb-m3-set-index',
                    'aria-label':rowName+' options','aria-expanded':optionsOpen,'aria-controls':activeRow?activeOptionsId:optionsId}),
            h('div',{'data-pi-reference':true},
                displayed&&!done&&row.kind!=='extension'&&Number.isFinite(displayed.load)&&displayed.unit===row.target.unit?
                    h(UiAction,{type:'button',variant:'text',disabled:busy,className:'mono wpb-m3-set-reference',
                        'data-reference-action':showLast&&row.kind==='working'?'last':'target',
                        'aria-label':(showLast&&row.kind==='working'?'Apply previous weight ':'Use target ')+displayed.load+' '+row.target.unit+' to set '+row.position+
                            ((!showLast||row.kind!=='working')&&row.target.rir!=null?' · Target '+row.target.rir+' RIR':''),
                        onClick:e=>{const input=e.currentTarget.closest('form')?.elements.namedItem('load');if(input&&!input.disabled&&!input.readOnly){input.value=String(displayed.load);input.dispatchEvent(new Event('input',{bubbles:true}));}}},
                        h('span',null,displayed.load),h('span',null,'×'+displayed.reps)):
                    h('span',{className:'mono wpb-m3-set-reference'},displayed?(displayed.load===null?'— × '+displayed.reps:displayed.load+' × '+displayed.reps):'—')),
            h('div',null,
                h(UiField,{bare:true,className:'mono wpb-m3-set-value',name:'load',type:'number',inputMode:'decimal',min:0,step:'0.01',required:true,
                    'aria-label':'Load ('+row.target.unit+')',disabled:busy,readOnly:row.kind==='extension',enterKeyHint:'next',onFocus:selectWorkoutNumericInput,onClick:selectWorkoutNumericInput,onKeyDown:e=>workoutNumericEnter(e,'Reps','form'),defaultValue:entryDefault.load??''})),
            h('div',null,
                h(UiField,{bare:true,className:'mono wpb-m3-set-value',name:'reps',type:'number',inputMode:'numeric',min:1,max:100,step:1,required:true,
                    'aria-label':'Reps',disabled:busy,enterKeyHint:'done',onFocus:selectWorkoutNumericInput,onClick:selectWorkoutNumericInput,onKeyDown:e=>workoutNumericEnter(e,null,'form'),defaultValue:entryDefault.reps})),
            h(UiAction,{variant:activeRow?'primary':'tonal',className:'wpb-rewrite-log-submit',type:'submit',disabled:busy,
                'data-icon-only':activeRow&&!done?undefined:true,'aria-label':done?'Save actual':'Complete set'},
                activeRow&&!done?'Log':h(done?Pencil:Check,{size:19,strokeWidth:2.5,'aria-hidden':true}))),
        h('div',{className:'wpb-m3-row-details',id:optionsId,hidden:!activeRow&&!optionsOpen},
            activeRow&&!done&&h(ActualDraftSteppers,{stock:actualStock,unit:row.target.unit,busy,readOnlyLoad:row.kind==='extension',onLoadDraft:value=>setPlateDraft({key:loadFormKey,value})}),
            activeRow&&!done&&onPlate&&h(InlineWorkoutPlateStrip,{inventory:actualStock?.plateInventory,unit:row.target.unit,draftLoad,busy,rowId:row.id,
                onOpen:e=>onPlate(row,e.currentTarget.closest('form')?.elements.namedItem('load')?.value??null)}),
            activeRow&&!done&&row.kind==='working'&&h('details',{'data-draft-set-effort':estimate?'estimated':'unavailable',className:'wpb-m3-effort-estimate'},
                h('summary',null,(estimate?'Estimated '+(estimate.low===estimate.high?'~'+estimate.low:estimate.low+'–'+estimate.high)+' RIR':'No effort estimate yet')+' · Plan '+(row.target.rir==null?'not set':row.target.rir+' RIR')),
                h('p',null,estimate?'Based on three matching first sets at '+estimate.load+' '+estimate.unit+' × '+estimate.reps+'. Actual effort is logged separately.':
                    review.reason==='DRAFT_VIEW_STALE'?'Workout changed. Reopen the current set.':effort?'This weight and rep count do not match the verified sets.':'Needs three recent comparable first barbell sets with independently recorded effort.')),
            activeRow&&!done&&row.kind==='working'&&h('div',{className:'wpb-m3-draft-fills','data-draft-fills':row.id},
                h(UiAction,{type:'button',variant:'text',disabled:busy,onClick:e=>fillDraft(e,row.target),'data-draft-fill':'target'},row.target.load===null?'Use target reps':'Target '+row.target.reps+' × '+row.target.load),
                last?.actual?.unit===row.target.unit&&h(UiAction,{type:'button',variant:'text',disabled:busy,onClick:e=>fillDraft(e,last.actual),'data-draft-fill':'last'},'Last '+last.actual.reps+' × '+last.actual.load)),
            h(WorkoutEffortDraft,{initial:done?row.actual.rir:null,planned:row.target.rir,palette,busy}),
            h('div',{className:'wpb-m3-set-options',id:activeOptionsId,hidden:activeRow&&!optionsOpen},
                h('details',null,h('summary',null,'Set feedback'),
                    actualFlags.map(([key,title])=>h('label',{key},h(UiField,{type:'checkbox',name:key,defaultChecked:row.actual?.[key]===true,disabled:busy}),title))),
                row.status==='pending'&&(row.kind!=='extension'||!activeRow)&&action(row.kind==='extension'?'Stop extensions':'Skip set',
                    ()=>onEvent(row.kind==='extension'?'stop_extensions':'skip',row.id),busy,'text')),
            activeRow&&row.kind==='extension'&&row.status==='pending'&&action('Stop extensions',
                ()=>onEvent('stop_extensions',row.id),busy,'tonal',{'data-stop-active-extension':row.id})),
        ),
        targetEditable&&!groupBlocked&&!extensionBlocked&&(activeRow||optionsOpen)&&actualStock?.unit===row.target.unit&&actualStock.loads?.length>0&&
            h(PendingTargetEditor,{key:JSON.stringify(row.target),row,stock:actualStock,busy,onSave:onEditTarget}),
        row.kind!=='extension'&&(done||row.status==='skipped')&&action('Undo set',()=>onEvent('undo',row.id),busy||undoBlocked));
}
const metricNames={heaviestLoad:'Heaviest load',estimated1RM:'Estimated 1RM',totalLoadVolume:'Total load volume',
    highestSetVolume:'Highest set volume',totalReps:'Total reps',workingSets:'Working sets',
    matchedSetPerformance:'Comparable individual-set performance',matchedEffort:'Comparable effort at the same load and reps'};
function recordMetric(metric,unit){
    const [kind,key]=metric.split(':');
    if(kind==='repsAtLoad')return 'Most reps at '+Number(key)/100+' '+unit;
    if(kind==='loadAtReps')return 'Heaviest load for '+key+' reps';
    return metricNames[metric]??label(metric);
}
function recordValue(metric,value,unit){
    const count=['totalReps','workingSets'].includes(metric)||metric.startsWith('repsAtLoad:');
    return (count?value:value/100).toLocaleString(undefined,{maximumFractionDigits:2})+
        (count?'':metric.endsWith('Volume')?' '+unit+' × reps':' '+unit);
}
// Recap images use only the exact previewed presentation projection. No history
// lookup, network call, prescription calculation, storage write or inferred PR.
function RecapImage({kind,title,subtitle,lines,disclosure,summaryLines,summaryDisclosure,busy}){
    const [prepared,setPrepared]=useState(null),[notice,setNotice]=useState(''),[summaryOnly,setSummaryOnly]=useState(false),[sharing,setSharing]=useState(false);
    const shareFlight=useRef(false);
    // Summary mode is an explicit whitelist of verified totals, not a
    // string-based redaction of exercise names, dates or load details.
    const previewSubtitle=summaryOnly?'Activity summary':subtitle;
    const previewLines=summaryOnly?summaryLines:lines;
    const previewDisclosure=summaryOnly?summaryDisclosure:disclosure;
    const signature=JSON.stringify([kind,title,previewSubtitle,previewLines,previewDisclosure]);
    const current=prepared?.signature===signature?prepared:null;
    const prepare=()=>{
        setPrepared(null);setNotice('');
        try{
            const C=THEMES[readPresentationTheme()].palette,canvas=document.createElement('canvas');
            const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
            const W=1080,pad=88,inner=W-2*pad;
            const block=(value,size,weight,color,width=inner)=>{
                ctx.font=weight+' '+size+'px sans-serif';
                const rows=[];let line='';
                for(const word of String(value).split(/\s+/)){
                    const next=line?line+' '+word:word;
                    if(ctx.measureText(next).width<=width){line=next;continue;}
                    if(line)rows.push(line);line='';
                    let part='';
                    for(const char of word){
                        if(ctx.measureText(part+char).width>width&&part){rows.push(part);part='';}
                        part+=char;
                    }
                    line=part;
                }
                if(line)rows.push(line);
                const step=Math.ceil(size*1.32);
                return {rows,font:ctx.font,color,step,height:step*rows.length};
            };
            // Style only the selected preview. The weekly projection starts
            // with workout count and set totals, the workout with set totals.
            const headline=block(title,76,800,C.text),subhead=block(previewSubtitle,36,500,C.muted);
            const count=kind==='weekly-recap'?2:1;
            const totals=previewLines.slice(0,count).map((line,i)=>{
                // Keep values and labels together when totals gain digits.
                const weight=i?600:800,width=inner-80;
                let size=i?48:72;
                ctx.font=weight+' '+size+'px sans-serif';
                size=Math.max(40,Math.min(size,Math.floor(size*width/ctx.measureText(line).width)));
                return block(line,size,weight,C.accentText,width);
            });
            const details=previewLines.slice(count).map(line=>block(line,38,600,C.text));
            const foot=block(previewDisclosure,30,500,C.muted);
            const panelHeight=totals.reduce((h,b)=>h+b.height,96);
            const panelTop=220+headline.height+subhead.height;
            const contentBottom=panelTop+panelHeight+details.reduce((h,b)=>h+32+b.height,0);
            const H=Math.max(W,contentBottom+80+foot.height+pad);
            if(H>8192)throw Error('Image too tall');
            canvas.width=W;canvas.height=H;ctx.fillStyle=C.bg;ctx.fillRect(0,0,W,H);
            const surface=(x,y,w,h,r,color)=>{
                ctx.fillStyle=color;
                if(!ctx.roundRect){ctx.fillRect(x,y,w,h);return;}
                ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
            };
            const draw=(b,y,x=pad)=>{
                ctx.font=b.font;ctx.fillStyle=b.color;
                for(const line of b.rows){ctx.fillText(line,x,y);y+=b.step;}
                return y;
            };
            surface(32,32,W-64,H-64,52,C.card);
            ctx.textBaseline='top';
            const ink=C.accentInk??C.accent;
            // Barbell mark beside the wordmark, independent of training data.
            surface(pad,104,84,8,4,ink);
            for(const x of [8,64])surface(pad+x,92,12,32,6,ink);
            for(const x of [24,48])surface(pad+x,82,12,52,6,ink);
            draw(block('PURSUIT IRON',32,800,ink),90,pad+108);
            draw(subhead,draw(headline,168)+4);
            const footTop=H-pad-foot.height;
            const extra=footTop-80-contentBottom;
            surface(pad,panelTop,inner,panelHeight+extra,36,C.accent);
            let y=panelTop+48+extra/2;
            for(const b of totals)y=draw(b,y,pad+40);
            y=panelTop+panelHeight+extra;
            for(const b of details)y=draw(b,y+32);
            ctx.fillStyle=C.border;ctx.fillRect(pad,footTop-40,inner,3);
            draw(foot,footTop);
            const url=canvas.toDataURL('image/png');if(!url.startsWith('data:image/png;base64,'))throw Error('PNG unavailable');
            setPrepared({signature,url});
        }catch{setNotice('Could not prepare the image. No training data was changed.');}
    };
    const filename='pursuit-iron-'+kind+(summaryOnly?'-summary':'')+'.png';
    let shareFile=null;
    if(current&&typeof File==='function'&&typeof navigator.canShare==='function'&&typeof navigator.share==='function'){
        try{const candidate=new File([Uint8Array.from(atob(current.url.split(',')[1]),c=>c.charCodeAt(0))],filename,{type:'image/png'});
            if(navigator.canShare({files:[candidate]}))shareFile=candidate;}catch{/* Download remains available. */}
    }
    const share=()=>{
        if(!shareFile||shareFlight.current)return;
        shareFlight.current=true;setSharing(true);setNotice('');
        const finish=()=>{shareFlight.current=false;setSharing(false);};
        try{Promise.resolve(navigator.share({files:[shareFile]})).catch(e=>{if(e?.name!=='AbortError')setNotice('Sharing unavailable. Download the image instead.');}).finally(finish);}
        catch{setNotice('Sharing unavailable. Download the image instead.');finish();}
    };
    return h('details',{'data-rewrite-recap':kind,className:'wpb-rewrite-recap'},
        h(UiSummary,{variant:'disclosure'},kind==='weekly-recap'?'Share weekly recap':'Share workout recap'),
        h('div',{className:'wpb-rewrite-recap-content'},
            h('label',{className:'wpb-rewrite-recap-privacy'},h(UiField,{type:'checkbox',checked:summaryOnly,disabled:busy||sharing,'data-recap-summary-only':true,onChange:e=>{setSummaryOnly(e.target.checked);setPrepared(null);setNotice('');}}),
                h('span',null,h('strong',null,'Summary only'),h('small',null,'Hide dates, loads and exercise details'))),
            h('p',{className:'wpb-rewrite-support'},'No notes, profile, gym identifiers or workout IDs are included. Nothing is uploaded automatically.'),
            h('div',{'data-recap-preview':true,'data-recap-mode':summaryOnly?'summary':'detailed',className:'wpb-rewrite-recap-data'},h('strong',null,title),h('p',null,previewSubtitle),
                h('ul',null,previewLines.map((line,i)=>h('li',{key:i,'data-recap-line':true},line))),h('p',{className:'wpb-rewrite-support'},previewDisclosure)),
            !current&&action('Prepare recap image',prepare,busy||sharing,'primary',{'data-recap-prepare':true}),
            current&&h('div',{'data-recap-ready':true,className:'wpb-rewrite-recap-ready'},
                h('h4',null,'Image ready'),
                h('div',{className:'wpb-rewrite-recap-actions',role:'group','aria-label':'Recap image actions'},
                    h(UiAction,{as:'a',variant:'primary',href:current.url,download:filename,'data-recap-download':true},'Download image'),
                    shareFile&&action(sharing?'Sharing…':'Share image',share,busy||sharing,'tonal',{'data-recap-share':true}),
                    action('Discard image',()=>{setPrepared(null);setNotice('');},busy||sharing,'text',{'data-recap-discard':true})),
                h('img',{src:current.url,alt:'Prepared '+title+' image',style:{width:'100%',height:'auto',maxWidth:320}})),
            notice&&h('p',{role:'status'},notice)));
}
function WorkoutRecapImage({workout,busy}){
    const rows=workout.rows.filter(r=>r.kind==='working'&&r.status==='performed'&&r.actual);
    if(!rows.length)return null;
    const total=rows.reduce((n,r)=>n+r.actual.reps,0),volumes={lb:0,kg:0},groups=new Map();
    for(const r of rows){
        const a=r.actual,k=JSON.stringify([r.identity.exerciseId,r.identity.gymId,r.identity.equipmentInstanceId,r.identity.attachmentId,a.unit]);
        if(Object.hasOwn(volumes,a.unit))volumes[a.unit]+=a.load*a.reps;
        const g=groups.get(k)??{name:workout.customExerciseNames?.[r.identity.slotId]??exerciseName(r.identity.exerciseId),sets:0,reps:0,top:a};
        g.sets++;g.reps+=a.reps;if(a.load>g.top.load||a.load===g.top.load&&a.reps>g.top.reps)g.top=a;groups.set(k,g);
    }
    const entries=[...groups.entries()],display=entries.slice(0,20),evidence=workout.recapEvidence;
    const strength=new Map((evidence?.strength??[]).map(e=>[e.scope,e.estimated1RM]));
    const records=new Map((evidence?.records?.groups??[]).map(g=>[g.scope,g.metrics]));
    const recordCount=[...records.values()].reduce((n,ms)=>n+ms.length,0);
    // Keep the image bounded and avoid revealing physical scope identifiers.
    // Priority records first; omitted metrics are explicitly counted.
    const recordPriority=['heaviestLoad','estimated1RM','totalLoadVolume','totalReps','highestSetVolume','workingSets'];
    const recordLines=display.flatMap(([scope,g])=>(records.get(scope)??[]).slice().sort((a,b)=>
        (recordPriority.indexOf(a.metric)+1||100)-(recordPriority.indexOf(b.metric)+1||100))
        .map(m=>g.name+' · '+recordMetric(m.metric,g.top.unit)+': '+recordValue(m.metric,m.previous,g.top.unit)+' → '+recordValue(m.metric,m.value,g.top.unit))).slice(0,6);
    const duration=evidence?.duration,seconds=duration?Math.floor(duration.durationMs/1000):null;
    const timerLine=seconds===null?'Recorded timer unavailable':Math.floor(seconds/60)+'m '+seconds%60+'s recorded timer'+(duration.incomplete?' · incomplete, unmeasured time excluded':'');
    const number=n=>n.toLocaleString(undefined,{maximumFractionDigits:2});
    const lines=[rows.length+' working sets · '+total+' reps',...Object.entries(volumes).filter(([unit])=>rows.some(r=>r.actual.unit===unit)).map(([unit,n])=>number(n)+' '+unit+' × reps'),
        timerLine,entries.length+' recorded equipment '+(entries.length===1?'group':'groups'),
        ...display.map(([scope,g])=>g.name+' · '+g.sets+' sets · '+g.reps+' reps · heaviest recorded set '+g.top.load+' '+g.top.unit+' × '+g.top.reps+
            (strength.has(scope)?' · estimated 1RM '+number(strength.get(scope)/100)+' '+g.top.unit:'')),
        ...(!evidence?.strengthAvailable?['Estimated strength evidence unavailable.']:[]),
        ...(recordCount?[recordCount+' verified personal-record '+(recordCount===1?'metric':'metrics')+' (same recorded equipment and unit)',...recordLines,
            ...(recordCount>recordLines.length?[recordCount-recordLines.length+' additional verified record metrics not pictured.']:[])]:[]),
        ...(evidence?.records?.withheld?['Some record claims withheld: earlier history is incomplete.']:[]),
        ...(!evidence?.records?.available?['Personal-record evidence unavailable.']:[]),
        ...(entries.length>display.length?[entries.length-display.length+' additional equipment groups not pictured; included in totals.']:[])];
    return h(RecapImage,{kind:'workout-recap',title:'Workout complete',subtitle:new Date(workout.finishedAt).toISOString().slice(0,10)+' UTC',lines,busy,
        summaryLines:[rows.length+' working sets · '+total+' reps'],
        summaryDisclosure:'Verified performed working sets only, including added working sets. Warm-ups and technique extensions excluded. Dates, loads, exercise names and records are hidden.',
        disclosure:'Verified recorded working sets, including added working sets. Separate equipment groups and units. Estimated 1RM uses the performance engine’s eligible actual sets of 1–10 reps (Epley; no RIR inflation); not a tested maximum or personal record by itself. Only separately listed verified record improvements use replayed earlier history. Warm-ups and technique extensions excluded.'});
}
function StraightSetFeedback({reports,busy,onOpen}){
    return reports?.map(({slotId,exerciseId,missing})=>{
        const name=exerciseName(exerciseId),complete=missing?.length===0;
        if(!missing)return h('p',{key:slotId},'Straight sets recorded. Saved feedback is unavailable for review.');
        const title=complete?'Review feedback':'Report how it felt';
        return h('div',{key:slotId,className:'wpb-straight-report','data-straight-report':slotId,'data-reported':complete},
            h('strong',null,name),
            h('p',{className:'wpb-rewrite-support'},complete?'Straight sets recorded. Fatigue and discomfort saved.':
                'Straight sets recorded. You can still report '+missing.join(' and ')+'.'),
            onOpen?action(title,()=>onOpen(slotId),busy,'tonal',{'aria-label':title+' for '+name}):
                h('p',{className:'wpb-rewrite-support'},'Finish the active workout to update feedback.'));
    });
}
function WorkoutCompletionSummary({performance,workoutId,busy,onHistory,onDismiss,reports,onFeedback}){
    const notices=performance?.prNotifications;
    const groups=notices?.status==='pr_notifications_ready'?notices.notifications:[];
    const withheld=notices?.withheldEventIds?.length??0;
    return h(UiCard,{className:'wpb-rewrite-card','data-workout-completion':true},
        h(UiSectionTitle,null,'Workout saved'),
        h(StraightSetFeedback,{reports,busy,onOpen:onFeedback}),
        action('View saved workout',()=>onHistory(),busy||!workoutId,'tonal',{'data-workout-completion-history':workoutId}),
        action('Share recap from saved workout',()=>onHistory(),busy||!workoutId,'text',{'data-completion-recap-source':workoutId}),
        groups.length>0&&h('h3',null,'New verified personal records'),
        groups.map(g=>{
            const [exerciseId,gymId,equipmentInstanceId,attachmentId,unit]=JSON.parse(g.scope);
            return h('div',{key:g.id,'data-workout-pr':true},
                h('h4',null,EXERCISES.find(e=>e.id===exerciseId)?.name??label(exerciseId)),
                h('p',null,[gymId,equipmentInstanceId,attachmentId].join(' / ')),
                h('ul',null,g.metrics.map(m=>h('li',{key:m.eventId},recordMetric(m.metric,unit)+': '+
                    recordValue(m.metric,m.previous,unit)+' → '+recordValue(m.metric,m.value,unit)))),
                g.workoutId===workoutId&&action('View PR sets',()=>onHistory(g.scope),busy,'text',{'aria-label':'View PR sets for '+(EXERCISES.find(e=>e.id===exerciseId)?.name??label(exerciseId)),'data-workout-completion-pr-history':g.scope}));
        }),
        withheld>0&&h('p',null,'Improvements were recorded, but incomplete earlier history prevents a verified personal-record claim. See Progress for replayed records.'),
        performance?.status!=='performance_review'&&h('p',null,'Your workout was saved. Performance records could not be verified yet.'),
        action('Dismiss summary',onDismiss,false,'tonal'));
}
function StrengthEvidenceChart({points,unit,busy,onSource}){
    const [windowSize,setWindowSize]=useState('all'),[inspected,setInspected]=useState(null);
    if(!points.length)return h('p',null,'No eligible strength estimates yet.');
    const visible=windowSize==='all'?points:points.slice(-Number(windowSize));
    const chosen=visible.find(p=>p.workoutId===inspected)??visible.at(-1);
    const values=visible.map(p=>p.estimated1RM/100);
    const low=Math.min(...values),high=Math.max(...values),span=high-low||1;
    const x=i=>visible.length===1?160:20+280*i/(visible.length-1);
    const y=value=>high===low?65:108-86*(value-low)/span;
    const date=p=>new Date(p.completedAt).toLocaleDateString();
    return h('div',{'data-strength-evidence-chart':true},
        h('label',null,'Chart exposures',h(UiField,{as:'select',value:windowSize,'data-strength-chart-window':true,onChange:e=>{setWindowSize(e.target.value);setInspected(null);}},
            [['all','All available exposures'],['20','Latest 20'],['10','Latest 10'],['5','Latest 5'],['1','Latest exposure']].map(([id,title])=>h('option',{key:id,value:id},title)))),
        h('p',{'data-strength-chart-count':visible.length},'Showing '+visible.length+' of '+points.length+' available exposures. Horizontal spacing represents exposure order, not elapsed time.'),
        h('svg',{viewBox:'0 0 320 130',width:'100%',role:'img','aria-label':'Estimated one-rep max across selected recorded exposures, '+unit},
            h('path',{d:'M20 15 V108 H300',stroke:'currentColor',opacity:.25,fill:'none'}),
            h('polyline',{points:values.map((v,i)=>x(i)+','+y(v)).join(' '),stroke:'currentColor',strokeWidth:2,fill:'none'}),
            values.map((v,i)=>h('circle',{key:visible[i].workoutId,cx:x(i),cy:y(v),r:visible[i].workoutId===chosen.workoutId?5:3,fill:'currentColor'}))),
        h('label',null,'Inspect exposure',h(UiField,{as:'select',value:chosen.workoutId,'data-strength-chart-inspect':true,onChange:e=>setInspected(e.target.value)},
            visible.map((p,i)=>h('option',{key:p.workoutId,value:p.workoutId},(i+1)+'. '+date(p)+' · '+recordValue('estimated1RM',p.estimated1RM,unit))))),
        h('p',{role:'status','data-strength-chart-selected':chosen.workoutId,'data-strength-chart-value':chosen.estimated1RM,'data-strength-chart-at':chosen.completedAt},
            date(chosen)+' · '+recordValue('estimated1RM',chosen.estimated1RM,unit)+' estimated 1RM'),
        onSource&&action('Open source workout',()=>onSource(chosen.workoutId),busy||!chosen.workoutId,'tonal',{'data-strength-source-workout':chosen.workoutId}),
        h('p',null,'First: '+recordValue('estimated1RM',visible[0].estimated1RM,unit)+' · Latest: '+recordValue('estimated1RM',visible.at(-1).estimated1RM,unit)),
        h('details',null,h(UiSummary,{variant:'disclosure'},'View exact chart values'),
            h('ul',null,visible.map(p=>h('li',{key:p.workoutId,'data-strength-chart-row':p.workoutId,'data-estimate':p.estimated1RM,'data-completed-at':p.completedAt},
                date(p)+' · '+recordValue('estimated1RM',p.estimated1RM,unit))))));
}
function ChartPinOrder({prefs,scopes,busy,onSave}){
    const [draft,setDraft]=useState(null),[choice,setChoice]=useState(''),[notice,setNotice]=useState('');
    const choices=[...new Map(scopes.map(s=>[s.exerciseId,{id:s.exerciseId,name:s.exerciseName??exerciseName(s.exerciseId)}])).values()].sort((a,b)=>a.name.localeCompare(b.name));
    const name=id=>choices.find(e=>e.id===id)?.name??id+' (no verified history)';
    const pins=draft??prefs.current,changed=JSON.stringify(pins)!==JSON.stringify(prefs.current)||prefs.raw===null&&draft!==null;
    const move=(id,offset)=>setDraft(old=>{const next=[...(old??prefs.current)],i=next.indexOf(id),j=i+offset;if(i<0||j<0||j>=next.length)return next;[next[i],next[j]]=[next[j],next[i]];return next;});
    const originalAvailable=prefs.raw===null&&Array.isArray(prefs.original)&&prefs.original.length>0;
    return h('details',{'data-chart-pin-order':true,className:'wpb-chart-favorites'},
        h(UiSummary,{variant:'disclosure'},'Favorite chart order · '+prefs.current.length+' saved'),
        h('p',null,'Chart pins are separate from exercise favorites. Pin movements, not pooled records: all equipment histories stay distinct. Saved on this device only.'),
        !prefs.ready?h('p',{role:'status'},'Saved chart preferences are unreadable; original values are retained.'):
            h('div',null,
                prefs.originalIssue&&h('p',null,'Original chart preferences require review and have not been changed.'),
                originalAvailable&&action('Copy original chart pins to draft',()=>{setDraft([...prefs.original]);setNotice('');},busy||draft!==null,'tonal'),
                pins.map((id,i)=>h('div',{key:id,'data-chart-pin-row':id},
                    h('p',null,name(id)),h('div',null,
                        action('Move '+name(id)+' up',()=>move(id,-1),busy||i===0,'text'),
                        action('Move '+name(id)+' down',()=>move(id,1),busy||i===pins.length-1,'text'),
                        action('Remove '+name(id)+' pin',()=>setDraft(pins.filter(x=>x!==id)),busy,'text')))),
                h('label',null,'Pin a verified movement',h(UiField,{as:'select',value:choice,disabled:busy,'data-chart-pin-choice':true,onChange:e=>setChoice(e.target.value)},
                    h('option',{value:''},'Choose movement'),choices.filter(e=>!pins.includes(e.id)).map(e=>h('option',{key:e.id,value:e.id},e.name)))),
                action('Add chart pin',()=>{if(choice&&!pins.includes(choice)){setDraft([...pins,choice]);setChoice('');}},busy||!choice||pins.length>=50,'tonal'),
                action('Save chart order',()=>{const result=onSave(pins,prefs.raw);if(result){setDraft(null);setNotice('Chart order saved.');}else setNotice('Unable to save chart order; previous preference retained.');},busy||!changed,'primary'),
                action('Discard chart order draft',()=>{setDraft(null);setNotice('');},busy||draft===null,'text'),
                notice&&h('p',{role:'status'},notice)));
}
// Explicit local export of the selected revision-bound read model only.
// No additional history lookup, inferred values, workspace serialization or write.
function ScopedPerformanceExport({dashboard:d,busy}){
    const s=d.selected,[prepared,setPrepared]=useState(null);
    const current=prepared?.revision===d.workspaceRevision&&prepared?.scopeId===s.id;
    const prepare=()=>{
        if(busy)return;
        const snapshot={
            format:'pursuit-iron-verified-performance-v1',
            scope:{exerciseId:s.exerciseId,exerciseName:s.exerciseName??exerciseName(s.exerciseId),gymId:s.gymId,equipmentInstanceId:s.equipmentInstanceId,attachmentId:s.attachmentId,unit:s.unit},
            coverage:{scope:d.historyCoverage.scope,replayedWorkouts:d.historyCoverage.replayedWorkouts,sourceArchiveIncluded:false},
            records:Object.entries(d.records).map(([metric,r])=>({metric,rawValue:r.value,displayValue:recordValue(metric,r.value,s.unit),completedAt:r.completedAt})),
            estimatedStrength:{method:'Epley, actual performed sets of 1–10 reps',available:d.strengthEvidenceTotal,exported:d.strengthEvidence.length,exposures:d.strengthEvidence.map(p=>({completedAt:p.completedAt,estimated1RM:p.estimated1RM/100,unit:s.unit}))},
            improvements:{available:d.eventTotal,exported:d.events.length,events:d.events.map(e=>({metric:e.metric,previousRaw:e.previous,valueRaw:e.value,previousDisplay:recordValue(e.metric,e.previous,s.unit),valueDisplay:recordValue(e.metric,e.value,s.unit),completedAt:e.completedAt}))}
        };
        setPrepared({revision:d.workspaceRevision,scopeId:s.id,bytes:JSON.stringify(snapshot,null,2)});
    };
    return h('details',{'data-performance-export':true},h(UiSummary,{variant:'disclosure'},'Export verified performance'),
        h('p',null,'Save a local JSON snapshot of the selected movement, gym, equipment and attachment. It contains the available dashboard records, estimates and improvements, not all workouts or original archived history.'),
        h('p',{className:'wpb-rewrite-support'},'The file includes equipment identities and performance dates. It does not include notes, profile measurements, other equipment histories or a restorable backup.'),
        h('p',null,d.strengthEvidence.length+' of '+d.strengthEvidenceTotal+' strength exposures · '+d.events.length+' of '+d.eventTotal+' improvements'),
        action('Prepare performance export',prepare,busy,'tonal'),
        current&&!busy&&h('div',{'data-performance-export-ready':true},
            h(BackupDownload,{bytes:prepared.bytes,name:'pursuit-iron-performance.json',caption:'Download performance JSON',actionVariant:'tonal'}),
            action('Discard performance export',()=>setPrepared(null),busy,'text')));
}
function VerifiedOverviewTrend({points,unit}){
    if(!Array.isArray(points)||points.length<2)return null;
    const values=points.map(p=>p.estimated1RM),lo=Math.min(...values),hi=Math.max(...values),span=hi-lo;
    const xy=values.map((value,i)=>[8+i*284/(values.length-1),span?64-(value-lo)*56/span:36]);
    return h('svg',{viewBox:'0 0 300 72',className:'wpb-verified-overview-trend',role:'img',
        'aria-label':'Estimated one rep maximum, '+points.map(p=>(p.estimated1RM/100).toLocaleString()+' '+unit).join(', '),
        'data-overview-trend':true},
        h('polyline',{points:xy.map(p=>p.join(',')).join(' '),stroke:'currentColor',strokeWidth:2.5,strokeLinejoin:'round',strokeLinecap:'round',fill:'none',vectorEffect:'non-scaling-stroke'}),
        xy.map(([cx,cy],i)=>h('circle',{key:points[i].workoutId,cx,cy,r:i===xy.length-1?4:2.5,fill:'currentColor','data-overview-trend-workout':points[i].workoutId,'data-estimated-1rm':values[i]})));
}
function VerifiedProgressOverview({model,scopes,busy,navigationBusy=busy,onScope,onVolume,onStrength,onDay,onImprovement}){
    if(!model)return null;
    if(model.status!=='ready')return section('Training overview',h('p',null,'Recent activity is unavailable. You can still view individual workout records below.'));
    const m=model,w=m.week,n=v=>Number(v).toLocaleString(undefined,{maximumFractionDigits:1});
    const scopePeers=setupScopePeers(scopes,'equipmentLabels');
    const scopeName=id=>{const s=scopes.find(v=>v.id===id);return s?[(s.exerciseName??exerciseName(s.exerciseId)),setupScopeText(s,s.equipmentLabels,scopePeers),s.unit].join(' · '):id;};
    const durationMinutes=Math.floor(w.durationMs/60000);
    const weekdayLabel=date=>new Intl.DateTimeFormat(undefined,{weekday:'short',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
    return h('div',{'data-verified-progress-overview':true},
        h('div',{className:'wpb-progress-overview-lead','data-progress-overview-lead':true},
        section('Last 7 days',h('div',{className:'wpb-progress-week-content'},
            h('div',{className:'wpb-progress-week-hero'},h('p',{className:'wpb-rewrite-support'},m.from+' – '+m.through+' · '+m.timeZone),
            h('h3',{'data-overview-workouts':w.workouts},h('strong',null,w.workouts),h('span',null,' completed '+(w.workouts===1?'workout':'workouts')))),
            m.partial&&h('p',{className:'wpb-rewrite-support'},'Some older workouts are not included in this summary.'),
            h('dl',{className:'wpb-rewrite-record-grid wpb-overview-week-metrics'},
                h('div',null,h('dt',null,'Working sets'),h('dd',{'data-overview-working-sets':w.workingSets},w.workingSets)),
                h('div',null,h('dt',null,'Reps'),h('dd',{'data-overview-reps':w.totalReps},w.totalReps)),
                ...Object.entries(w.loadVolumeByUnit).map(([unit,value])=>h('div',{key:unit},h('dt',null,unit+' × reps'),h('dd',{'data-overview-volume-unit':unit,'data-overview-volume':value},n(value)))),
                h('div',null,h('dt',null,'Time logged'),h('dd',{'data-overview-duration-ms':w.durationMs},Math.floor(durationMinutes/60)+'h '+durationMinutes%60+'m'))),
            w.incompleteDurations>0&&h('p',{className:'wpb-rewrite-support'},w.incompleteDurations+' workouts have missing timer data. Only recorded time is shown.'),
            action('View training volume',onVolume,busy,'tonal'))),
        section('Consistency · last 4 weeks',h('div',null,
            h('p',{'data-overview-trained-days':m.trainedDays,className:'wpb-progress-consistency-count'},h('strong',null,m.trainedDays),h('span',null,' of 28 days with completed workouts')),
            h('p',{'data-overview-streak-weeks':m.streakWeeks},m.streakWeeks?m.streakWeeks+'-week '+(m.partial?'verified ':'')+'training streak':'No current '+(m.partial?'verified ':'')+'weekly training streak'),
            h('div',{className:'wpb-progress-calendar-labels','data-overview-weekday-labels':true,'aria-hidden':true},
                m.days.slice(0,7).map(d=>h('span',{key:d.date},weekdayLabel(d.date)))),
            h('ol',{className:'wpb-verified-activity-grid','aria-label':'Last 28 calendar days'},m.days.map(d=>h('li',{key:d.date,'data-overview-day':d.date,'data-workout-count':d.workouts,
                'aria-label':d.date+': '+d.workouts+' completed workouts',title:d.date+': '+d.workouts+' completed workouts'},d.workouts>0?h('button',{type:'button',disabled:busy,onClick:()=>onDay(d.date),'data-overview-open-day':d.date,'aria-label':'View completed workouts on '+d.date},h('span',null,d.date.slice(-2)),h('strong',null,d.workouts)):h('span',{className:'wpb-overview-rest-day'},h('span',null,d.date.slice(-2)),h('strong',null,'–'))))),
            h('p',{className:'wpb-rewrite-support wpb-progress-calendar-key'},'Select a training day to view its workouts. A dash means no completed workouts.')))),
        m.featured&&section('Strength trend',h('div',null,
            h('p',{'data-overview-featured-scope':m.featured.scope,className:'wpb-history-full-scope'},scopeName(m.featured.scope)),
            h('p',null,m.featured.workouts+' workouts in the last 8 weeks · Estimated 1RM: '+n(m.featured.first/100)+' → '+n(m.featured.latest/100)+' '+JSON.parse(m.featured.scope)[4]),
            h(VerifiedOverviewTrend,{points:m.featured.points,unit:JSON.parse(m.featured.scope)[4]}),
            action('View strength trend',()=>onScope(m.featured.scope),busy,'tonal',{'data-overview-open-scope':m.featured.scope}))),
        section('Recent improvements',h('div',null,
            h('p',{'data-overview-improvement-count':m.improvementCount},m.improvementCount===0?'No new improvements recorded this week.':m.improvementCount+' '+(m.improvementCount===1?'improvement':'improvements')+' in the last 7 days'),
            m.recentImprovements.map(e=>{
                const unit=JSON.parse(e.scope)[4];
                return h('div',{key:e.id,'data-overview-improvement':e.id},
                    h(UiSectionTitle,{as:'h3',className:'wpb-overview-improvement-title'},recordMetric(e.metric,unit)),
                    h('p',{className:'wpb-history-full-scope wpb-rewrite-support'},scopeName(e.scope)),
                    h('dl',{className:'wpb-overview-improvement-values'},
                        h('div',null,h('dt',null,'Previous'),h('dd',{'data-overview-previous-value':e.previous},recordValue(e.metric,e.previous,unit))),
                        h('div',null,h('dt',null,'Improved'),h('dd',{'data-overview-improved-value':e.value},recordValue(e.metric,e.value,unit)))),
                    h('div',{className:'wpb-overview-improvement-actions'},
                        action('Exercise records',()=>onScope(e.scope),busy,'text',{'aria-label':'View equipment records','data-overview-open-scope':e.scope}),
                        action('View workout',()=>onImprovement(e.id),busy,'text',{'aria-label':'View source workout','data-overview-open-improvement':e.id,'data-overview-source-workout':e.workoutId})));
            }))),
        w.workouts>0&&h(RecapImage,{kind:'weekly-recap',title:'Training recap',subtitle:m.from+' – '+m.through+' · '+m.timeZone,busy,
                summaryLines:[w.workouts+' completed '+(w.workouts===1?'workout':'workouts'),w.workingSets+' working sets · '+w.totalReps+' reps',m.days.slice(-7).filter(d=>d.workouts>0).length+' of 7 days trained'],
                summaryDisclosure:(m.partial?'Partial verified history; older or unmatched activity excluded. ':'Available verified history. ')+'Working sets only. Dates, loads, exercise names and records are hidden.',
                lines:[w.workouts+' completed '+(w.workouts===1?'workout':'workouts'),w.workingSets+' working sets · '+w.totalReps+' reps',...Object.entries(w.loadVolumeByUnit).filter(([,value])=>value>0).map(([unit,value])=>n(value)+' '+unit+' × reps'),Math.floor(durationMinutes/60)+'h '+durationMinutes%60+'m recorded timer',m.improvementCount+' improved metrics',m.days.slice(-7).filter(d=>d.workouts>0).length+' of 7 days trained',
                    ...(m.verifiedRecordCount>0?[m.verifiedRecordCount+' verified personal-record '+(m.verifiedRecordCount===1?'metric':'metrics')]:[]),
                    ...(m.withheldRecordCount>0?[m.withheldRecordCount+' record '+(m.withheldRecordCount===1?'claim':'claims')+' withheld: earlier history is incomplete.']:[])],
                disclosure:(m.partial?'Partial verified history; older or unmatched activity excluded. ':'Available verified history. ')+(w.incompleteDurations?'Incomplete timer evidence: unmeasured time excluded. ':'')+'Working sets only; units are not pooled.'}),
        section('Strength standards',h('div',null,h('p',null,'Compare verified lifts, strength standards and training achievements.'),
            action('Open strength standards',onStrength,navigationBusy,'tonal',{'data-overview-open-strength':true,'data-rewrite-destination':'Strength'}))));
}
function PerformancePanel({dashboard,busy,onScope,onSourceWorkout,onScopeHistory,showOverview=false,onVolume,onStrength,onOverviewScope,onOverviewDay,onOverviewImprovement,favorites=[],favoriteReview,locked,onReviewFavorite,onAcceptFavorite,onCancelFavorite}){
    const d=dashboard,s=d.selected,partial=d.historyCoverage?.scope==='replay_history_only';
    const [scopeSearch,setScopeSearch]=useState(''),[scopeOrder,setScopeOrder]=useState('name'),[onlyFavorites,setOnlyFavorites]=useState(false),[chartPins,setChartPins]=useState(readChartPins);
    const terms=scopeSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const scopePeers=useMemo(()=>setupScopePeers(d.scopes,'equipmentLabels'),[d.scopes]);
    const scopeText=v=>(v.exerciseName??exerciseName(v.exerciseId))+(v.customArchived?' (archived)':'')+' · '+
        setupScopeText(v,v.equipmentLabels,scopePeers)+' · '+v.unit+
        (v.equipmentLabels&&!v.equipmentLabels.gymActive?' · inactive gym':'')+(v.equipmentLabels&&!v.equipmentLabels.equipmentActive?' · retired equipment':'');
    const searchableScope=v=>scopeText(v)+' '+v.gymId+' '+v.equipmentInstanceId+' '+v.attachmentId;
    const favoriteIds=new Set(favorites.filter(f=>f.favorite).map(f=>f.exerciseId));
    const matchingScopes=d.scopes.filter(v=>(!onlyFavorites||favoriteIds.has(v.exerciseId))&&terms.every(term=>searchableScope(v).toLowerCase().includes(term)));
    const selectedFavorite=s?favorites.find(f=>f.exerciseId===s.exerciseId):null;
    const review=s&&favoriteReview?.proposal.request.event.value.exerciseId===s.exerciseId?favoriteReview:null;
    if(scopeOrder==='recent')matchingScopes.sort((a,b)=>(b.lastVerifiedAt??0)-(a.lastVerifiedAt??0)||a.id.localeCompare(b.id));
    if(scopeOrder==='pinned'){const rank=id=>{const i=chartPins.current.indexOf(id);return i<0?Infinity:i;};matchingScopes.sort((a,b)=>rank(a.exerciseId)===rank(b.exerciseId)?0:rank(a.exerciseId)<rank(b.exerciseId)?-1:1);}
    // Keep an existing selected scope visible even when the search excludes it.
    const retainedScope=s&&!matchingScopes.some(v=>v.id===s.id)?s:null;
    const offeredScopes=retainedScope?[retainedScope,...matchingScopes]:matchingScopes;
    const date=v=>new Date(v).toLocaleDateString();
    const recordSource=(metric,record,eventId=null)=>onSourceWorkout&&typeof record.workoutId==='string'&&action(
        'View workout',()=>onSourceWorkout(record.workoutId,s.id),busy||!!review,'text',{
            'aria-label':'View source workout for '+recordMetric(metric,s.unit),
            'data-performance-source-id':record.workoutId,
            ...(eventId===null?{'data-performance-record-source':metric}:{'data-performance-improvement-source':eventId})});
    return h('div',{'data-performance-dashboard':true},
        showOverview&&h(VerifiedProgressOverview,{model:d.overview,scopes:d.scopes,busy:busy||!!review||locked,navigationBusy:busy,onScope:onOverviewScope,onVolume,onStrength,onDay:onOverviewDay,onImprovement:onOverviewImprovement}),
        section('Training progress',h('div',null,
            h('p',{'data-performance-coverage':true},partial?
                'Verified replacement-engine history only. Earlier archived or unmatched records are not included; these are not verified lifetime PRs.':
                'Records derived from available replay-verified workouts.'),
            h('p',null,d.historyCoverage.replayedWorkouts+' verified workouts'),
            d.scopes.length>0&&h(ChartPinOrder,{prefs:chartPins,scopes:d.scopes,busy:busy||!!review,onSave:(ids,raw)=>{const result=saveChartPins(ids,raw);if(result.persisted)setChartPins(result.value);return result.persisted;}}),
            d.scopes.length>0&&h('div',{'data-performance-scope-search':true},
                h('label',null,'Find movement or equipment',h(UiField,{type:'search',value:scopeSearch,disabled:busy,onChange:e=>setScopeSearch(e.target.value)})),
                h('label',null,'History order',h(UiField,{as:'select',value:scopeOrder,disabled:busy,'data-performance-scope-order':true,onChange:e=>setScopeOrder(e.target.value)},
                    h('option',{value:'name'},'Exercise and equipment'),h('option',{value:'recent'},'Latest verified performance'),h('option',{value:'pinned'},'Favorite chart order'))),
                h('label',null,h(UiField,{type:'checkbox',checked:onlyFavorites,disabled:busy||!!review,'data-performance-favorites-only':true,onChange:e=>setOnlyFavorites(e.target.checked)}),'Favorite exercises only'),
                h('p',{role:'status','data-performance-search-count':matchingScopes.length},matchingScopes.length+' of '+d.scopes.length+' matching equipment histories'),
                retainedScope&&h('p',{className:'wpb-rewrite-support','data-retained-performance-scope':retainedScope.id},'Current history remains selected while you search.'),
                scopeSearch&&action('Clear history search',()=>setScopeSearch(''),busy,'text')),
            h('label',null,'Movement and equipment',h(UiField,{as:'select',value:s?.id??'',
                'data-performance-scope':true,disabled:busy||!!review,onChange:e=>onScope(e.target.value||null)},
                h('option',{value:''},'Choose exact movement and equipment'),
                offeredScopes.map(v=>h('option',{key:v.id,value:v.id},scopeText(v)+(retainedScope?.id===v.id?' (current selection)':''))))),
            !d.scopes.length&&h('p',null,'Complete a workout to begin tracking performance.'))),
        s&&section('Best verified performances',h('div',null,
            h('p',{className:'wpb-rewrite-support wpb-history-full-scope','data-performance-selected-equipment':true},scopeText(s)),
            h('details',null,h(UiSummary,{variant:'inline-disclosure'},'Recorded equipment IDs'),h('p',{className:'wpb-rewrite-support','data-performance-equipment-ids':true},s.gymId+' / '+s.equipmentInstanceId+' / '+s.attachmentId+' · '+s.unit)),
            onScopeHistory&&action('Open matching workout history',()=>onScopeHistory(s.id),busy||!!review,'tonal',{'data-performance-scope-history':true}),
            h('div',{'data-performance-favorite':s.exerciseId,'data-favorited':!!selectedFavorite?.favorite},
                h('p',{className:'wpb-rewrite-support'},'Exercise favorites are shared with Exercises. Equipment histories remain separate.'),
                !review&&action(selectedFavorite?.favorite?'Remove from favorites':'Add to favorites',()=>onReviewFavorite({exerciseId:s.exerciseId,favorite:!selectedFavorite?.favorite},selectedFavorite?.eventId??null),busy||locked||!onReviewFavorite||!!favoriteReview||!!s.customArchived&&!selectedFavorite?.favorite,'tonal'),
                review&&h('div',{'data-performance-favorite-review':true},h('p',null,review.proposal.request.event.value.favorite?'Save this exercise as a favorite.':'Remove this exercise from favorites.'),
                    action('Confirm favorite change',()=>onAcceptFavorite(s.id),busy,'primary'),action('Cancel favorite change',onCancelFavorite,busy,'text'))),
            Number.isSafeInteger(s.lastVerifiedAt)&&h('p',{'data-performance-last-verified':s.lastVerifiedAt},'Latest verified performance: '+date(s.lastVerifiedAt)),
            h('dl',{className:'wpb-rewrite-record-grid'},Object.entries(d.records).filter(([m])=>Object.hasOwn(metricNames,m)).map(([m,r])=>
                h('div',{key:m,'data-performance-metric':m},h('dt',null,recordMetric(m,s.unit)),
                    h('dd',null,h('strong',null,recordValue(m,r.value,s.unit)),h('small',null,' · '+date(r.completedAt)),recordSource(m,r))))),
            h('details',null,h(UiSummary,{variant:'disclosure'},'Rep-specific and load-specific records'),
                h('dl',null,Object.entries(d.records).filter(([m])=>!Object.hasOwn(metricNames,m)).map(([m,r])=>
                    h('div',{key:m},h('dt',null,recordMetric(m,s.unit)),h('dd',null,recordValue(m,r.value,s.unit),recordSource(m,r)))))))),
        s&&section('Performance export',h(ScopedPerformanceExport,{key:d.workspaceRevision+':'+s.id,dashboard:d,busy:busy||!!review})),
        s&&section('Estimated strength trend',h('div',null,
            h('p',null,'Epley estimate from actual performed sets of 1–10 reps, not a tested maximum. Showing '+d.strengthEvidence.length+' of '+d.strengthEvidenceTotal+' exposures.'),
            h(StrengthEvidenceChart,{key:s.id,points:d.strengthEvidence,unit:s.unit,busy:busy||!!review,onSource:onSourceWorkout?id=>onSourceWorkout(id,s.id):null}))),
        s&&section('Record improvements',h('div',null,
            h('p',null,'Showing '+d.events.length+' of '+d.eventTotal+' verified improvements.'),
            !d.events.length&&h('p',null,'No verified improvements beyond the initial baseline yet.'),
            h('ul',null,d.events.map(e=>h('li',{key:e.id},
                date(e.completedAt)+' · '+recordMetric(e.metric,s.unit)+': '+recordValue(e.metric,e.previous,s.unit)+' → '+recordValue(e.metric,e.value,s.unit),recordSource(e.metric,e,e.id)))))),
        s&&section('Progression and plateau review',h('div',null,
            h('p',null,'Comparable exposure windows are kept separate by plan, training day and effort. These observations never automatically change the plan.'),
            !d.plateaus.length&&h('p',null,'No comparable exposure window yet.'),
            d.plateaus.map(p=>h(UiCard,{key:p.id,className:'wpb-rewrite-card','data-plateau-status':p.status},
                h('h3',null,label(p.dayId)+' · '+label(p.phase)),
                h('p',null,label(p.status)+(p.trend?' · '+label(p.trend):'')),
                p.exposures!==undefined&&h('p',null,p.exposures+' comparable exposures'),
                p.gains?.length>0&&h('p',null,'Improved: '+p.gains.map(m=>recordMetric(m,s.unit)).join(', ')),
                p.declines?.length>0&&h('p',null,'Declined: '+p.declines.map(m=>recordMetric(m,s.unit)).join(', ')))))));
}
function StrengthDashboard({dashboard:d,busy,onReview}){
    const [unit,setUnit]=useState(d.displayUnit),[mode,setMode]=useState('lifted');
    const [liftSelections,setLifts]=useState(()=>Object.fromEntries(Object.entries(d.lifts.lifts).map(([k,r])=>[k,r.scope])));
    const [standards,setStandards]=useState(()=>Object.fromEntries(Object.entries(d.standards.choices??{}).map(([k,rows])=>
        [k,d.standards.selected?.find(r=>rows.some(v=>v.scope===r.scope))?.scope??null])));
    const [equivalents,setEquivalents]=useState(()=>d.standards.selected?.filter(r=>r.crossExerciseEstimate).map(r=>r.scope)??[]);
    const n=v=>v===null||v===undefined?'Not available':Number(v).toLocaleString(undefined,{maximumFractionDigits:2});
    const load=v=>v===null||v===undefined?'Not available':n(v)+' '+d.displayUnit;
    const identity=i=>[i.gymId,i.equipmentInstanceId,i.attachmentId,i.unit].join(' / ');
    const club=mode==='lifted'?d.lifted:d.estimated,a=d.achievements;
    const selectedStandards=Object.values(standards).filter(Boolean);
    const unconfirmedEquivalence=Object.values(d.standards.choices??{}).flat().some(c=>
        c.crossExerciseEstimate&&selectedStandards.includes(c.scope)&&!equivalents.includes(c.scope));
    const partial=d.historyCoverage.scope==='replay_history_only';
    return h('div',{'data-strength-dashboard':true},
        section('Strength and achievements',h('div',null,
            h('p',null,partial?'Verified replacement-engine records only; earlier history is not included in these totals or levels.':'Based on available replay-verified workouts.'),
            h('label',null,'Display units',h(UiField,{as:'select',value:unit,disabled:busy,onChange:e=>setUnit(e.target.value)},
                ['lb','kg'].map(v=>h('option',{key:v,value:v},v)))),
            h('p',null,'Choose comparable equipment below, then review to update the strength projections.'))),
        section('Strength profile',h('div',null,
            Object.entries(d.lifts.choices).map(([id,choices])=>h('div',{key:id},
                h('label',null,label(id),h(UiField,{as:'select',value:liftSelections[id]??'',disabled:busy,
                    onChange:e=>setLifts(old=>({...old,[id]:e.target.value||null}))},
                    h('option',{value:''},'Not selected'),
                    choices.map(c=>h('option',{key:c.scope,value:c.scope},identity(c.identity))))),
                h('p',null,'Actual single: '+load(d.lifts.lifts[id].actualSingle?.load)),
                h('p',null,'Estimated 1RM: '+load(d.lifts.lifts[id].estimated1RM?.load)))),
            h('p',{'data-bench-squat-total':true},'Bench + squat: '+load(d.lifts.benchSquatTotal.actual)+' actual / '+load(d.lifts.benchSquatTotal.estimate)+' estimated'),
            h('p',null,'Three-lift total: '+load(d.lifts.threeLiftTotal.actual)+' actual / '+load(d.lifts.threeLiftTotal.estimate)+' estimated'),
            h('p',null,'These are combined best training lifts, not competition totals. Deadlift is optional for the bench + squat view.'))),
        section('Strength Standards',h('div',null,
            d.standards.status!=='strength_standards_ready'?h('p',{'data-standards-unavailable':true},
                'Standards unavailable: '+label(d.standards.reason)+'. A reviewed bodyweight and reference profile are required.'):
                h('div',null,
                    h('p',null,'Pursuit heuristic strength score, not a population percentile or competition standard.'),
                    h('p',{'data-strength-score':true},'Score: '+(d.standards.overall===null?'Select comparable lifts':n(d.standards.overall)+' / 100 · '+d.standards.overallLevel)),
                    d.standards.missingPatterns.length>0&&h('p',null,'Missing movement patterns: '+d.standards.missingPatterns.join(', ')),
                    Object.entries(d.standards.choices).map(([id,choices])=>h('div',{key:id},
                        h('label',null,label(id),h(UiField,{as:'select',value:standards[id]??'',disabled:busy,
                            onChange:e=>setStandards(old=>({...old,[id]:e.target.value||null}))},
                            h('option',{value:''},'Not selected'),
                            choices.map(c=>h('option',{key:c.scope,value:c.scope},identity(c.identity)+(c.crossExerciseEstimate?' · estimated equivalence':''))))),
                        choices.filter(c=>c.crossExerciseEstimate&&standards[id]===c.scope).map(c=>h('label',{key:c.scope},
                            h(UiField,{type:'checkbox',checked:equivalents.includes(c.scope),disabled:busy,onChange:e=>
                                setEquivalents(old=>e.target.checked?[...new Set([...old,c.scope])]:old.filter(v=>v!==c.scope))}),
                            'Confirm comparable load convention for estimated equivalence')))),
                    d.standards.selected.map(r=>h('p',{key:r.scope},label(r.identity.exerciseId)+' · '+r.level+' · '+n(r.sourceLoad)+' '+r.unit+
                        (r.nextMilestone?' · Next '+r.nextMilestone.level+': '+n(r.nextMilestone.load)+' '+r.unit:''))),
                    d.trend?.status==='strength_standards_trend_ready'&&h('p',null,d.trend.points.length+' verified strength-score trend observations.')),
            action('Review strength selections',()=>onReview({displayUnit:unit,liftSelections,
                standardSelections:standards,equivalentScopes:equivalents.filter(v=>selectedStandards.includes(v))}),busy||unconfirmedEquivalence,'primary'))),
        section('1,000-pound club',h('div',{'data-strength-club':true},
            h('div',null,['lifted','estimated'].map(v=>h(UiChoice,{key:v,selected:mode===v,disabled:busy,onClick:()=>setMode(v)},label(v)))),
            h('p',null,mode==='lifted'?'Heaviest actual performed working-set loads, not necessarily singles.':'Estimated best 1RM from performed reps.'),
            club.rows.map(r=>h('p',{key:r.id},r.label+': '+(r.has?load(r.val):'No verified lift'))),
            h('p',{'data-club-total':true},(club.complete?'Total: ':'Partial total: ')+load(club.total)),
            h('progress',{max:100,value:club.thousandPct,'aria-label':'Progress towards 1,000 pounds'}),
            h('p',null,club.complete?(club.inThousand?'1,000-pound threshold reached in this view.':load(club.thousandRemaining)+' remaining'):
                'All three lifts are required to establish a club total.')),
        ),
        section('Level and milestones',h('div',{'data-achievement-level':a.level.level},
            h('h3',null,'Level '+a.level.level+' · '+a.level.title),
            h('p',null,a.level.xp+' XP · '+a.level.xpIntoLevel+' / '+a.level.xpForLevel+' to next level'),
            h('progress',{max:1,value:a.level.progress,'aria-label':'Experience to next level'}),
            h('p',null,a.milestones.filter(m=>m.done).length+' of '+a.milestones.length+' milestones earned in verified history'),
            a.coverage==='partial_replay_history'&&h('p',null,'Partial history: this is not your complete lifetime level.'),
            h('p',null,'Reporting zone: '+(a.timeZone??'Not available')+' · Tonnage in lb × reps.'),
            [...new Set(a.milestones.map(m=>m.category))].map(category=>h('details',{key:category},
                h('summary',null,category),
                a.milestones.filter(m=>m.category===category).map(m=>h('div',{key:m.id,'data-milestone-id':m.id},
                    h('h4',null,m.label+' · '+m.xp+' XP'),
                    h('p',null,m.description),
                    h('p',null,m.value===null?'Evidence unavailable':(m.done?'Earned · ':'')+n(m.value)+' / '+n(m.target)))))))));
}
const profileSites=['waist','chest','arms','thighs','hips','shoulders','calves','neck','left_arm','right_arm','left_thigh','right_thigh','left_calf','right_calf','body_fat'];
const profileNumber=v=>Number(v).toLocaleString(undefined,{maximumFractionDigits:2});
const profileMass=m=>m?profileNumber(m.value)+' '+m.unit:'Not recorded';
function ProfileSettingsForm({profile:p,busy,onReview}){
    const [reference,setReference]=useState(p.settings.reference??'');
    const [birth,setBirth]=useState(p.settings.birthDate??'');
    const [birthEstimated,setEstimated]=useState(p.settings.birthEstimated);
    const [override,setOverride]=useState(p.settings.bodyWeightOverride?.value??'');
    const [unit,setUnit]=useState(p.settings.bodyWeightOverride?.unit??'lb');
    return h('form',{'data-profile-settings':true,onSubmit:e=>{
        e.preventDefault();
        onReview('profile',{reference:reference||null,birthDate:birth||null,birthEstimated:!!birth&&birthEstimated,
            bodyWeightOverride:override===''?null:{value:Number(override),unit}},p.profileEventId);
    }},
        h('label',null,'Strength reference',h(UiField,{as:'select',name:'reference',value:reference,disabled:busy,onChange:e=>setReference(e.target.value)},
            h('option',{value:''},'Not set'),['unadjusted','male','female'].map(v=>h('option',{key:v,value:v},label(v))))),
        h('label',null,'Birth date (optional)',h(UiField,{type:'date',value:birth,disabled:busy,onChange:e=>setBirth(e.target.value)})),
        birth&&h('label',null,h(UiField,{type:'checkbox',checked:birthEstimated,disabled:busy,onChange:e=>setEstimated(e.target.checked)}),'Birth date is estimated'),
        h('div',{className:'wpb-rewrite-field-grid'},h('label',null,'Current bodyweight override (optional)',h(UiField,{type:'number',name:'override',min:.01,max:10000,step:'.01',
            value:override,disabled:busy,onChange:e=>setOverride(e.target.value)})),
        h('label',null,'Weight unit',h(UiField,{as:'select',value:unit,disabled:busy,onChange:e=>setUnit(e.target.value)},
            ['lb','kg'].map(v=>h('option',{key:v,value:v},v))))),
        h('p',null,'An override is not a dated weigh-in. A later measured weight supersedes it.'),
        action('Review profile settings',undefined,busy,'primary',{type:'submit'}));
}
function ProfileObservationForm({row=null,kind,defaultUnit='lb',busy,onReview}){
    const isWeight=kind==='weigh_in',original=isWeight?row?.mass:row?.measurement;
    const [site,setSite]=useState(row?.site??'waist');
    const [unit,setUnit]=useState(original?.unit??(isWeight?defaultUnit:'cm'));
    const [value,setValue]=useState(original?.value??'');
    const [day,setDay]=useState('');
    const unitOptions=isWeight?['lb','kg']:site==='body_fat'||row?.measurement?.unit==='percent'?['percent']:['cm','in'];
    return h('form',{'data-profile-observation':kind,onSubmit:e=>{
        e.preventDefault();
        const payload={...(row?{measurementId:row.measurementId,observedAt:row.observedAt}:
            day?{observedAt:new Date(day+'T00:00:00').getTime()}:{}),
            ...(isWeight?{mass:{value:Number(value),unit}}:{site,measurement:{value:Number(value),unit}})};
        onReview(kind,payload,row?.eventId??null);
    }},
        !isWeight&&h('label',null,'Measurement site',h(UiField,{as:'select',value:site,disabled:busy||!!row,onChange:e=>{
            setSite(e.target.value);setUnit(e.target.value==='body_fat'?'percent':'cm');
        }},[...new Set([...profileSites,site])].map(v=>h('option',{key:v,value:v},label(v))))),
        h('label',null,isWeight?'Measured bodyweight':'Measured value',h(UiField,{name:'value',type:'number',value,min:.01,max:10000,step:'.01',
            required:true,disabled:busy,onChange:e=>setValue(e.target.value)})),
        h('label',null,'Unit',h(UiField,{as:'select',value:unit,disabled:busy,onChange:e=>setUnit(e.target.value)},
            unitOptions.map(v=>h('option',{key:v,value:v},v)))),
        !row&&h('label',null,'Observation date (optional; otherwise now)',h(UiField,{type:'date',value:day,disabled:busy,onChange:e=>setDay(e.target.value)})),
        row&&h('p',null,'Original observation: '+new Date(row.observedAt).toLocaleString()),
        action(row?'Review observation correction':isWeight?'Review weigh-in':'Review measurement',undefined,busy,'tonal',{type:'submit'}));
}
// Original profile presentation uses only revision-matched read models.
function verifiedProfileShareRows(prefs,strength){
    const a=strength?.achievements,s=strength?.standards,club=strength?.lifted;
    const available=a?.status==='achievements_ready';
    const count=n=>Number.isFinite(n)?n.toLocaleString():'Not available';
    return prefs.share.map(id=>{
        const title=PROFILE_SHARE_CHOICES.find(c=>c.id===id)?.label??label(id);
        let value='Not available',detail='Verified workout history only.',lines;
        if(id==='level'&&available){value='Level '+a.level.level+' · '+a.level.title;detail=count(a.level.xp)+' verified XP';}
        if(id==='strength'&&s?.status==='strength_standards_ready'&&Number.isFinite(s.overall)){value=count(s.overall)+' / 100 · '+s.overallLevel;detail='Heuristic estimate; not a population percentile.';}
        if(id==='club'&&club){value=club.complete?count(Math.round(club.total))+' '+club.unit+' lifted total':'Three-lift total incomplete';detail='Best actual training loads; not a meet total.';}
        if(id==='prs'&&available){value=count(a.stats.prs)+' verified record milestones';detail='Distinct recorded exercise improvements by day.';}
        if(id==='achievements'&&available){value=a.milestones.filter(m=>m.done).length+' of '+a.milestones.length+' earned';}
        if(id==='streak'&&available){value=Number.isFinite(a.stats.best)?count(a.stats.best)+' weeks':'Not available';detail='Consecutive weeks with verified training.';}
        if(id==='favorites'){
            lines=prefs.favorites.map(liftId=>{
                const name=EXERCISES.find(e=>e.id===liftId)?.name??label(liftId),r=strength?.favoriteRecords?.[liftId];
                return name+(r?.scopeCount>1?' · '+r.scopeCount+' separate histories':
                    Number.isFinite(r?.estimated1RM)?' · '+count(r.estimated1RM/100)+' '+r.unit+' e1RM':'');
            });
            value=lines.join(' / ')||'Choose your favorite lifts';
            detail='Estimates only for single-scope movements; no pooled records.';
        }
        return {id,label:title,value,detail,...(lines?.length?{lines}:{})};
    });
}
function VerifiedProfileShare({prefs,strength,busy,palette,onSave,onClose}){
    const [draft,setDraft]=useState(()=>({share:[...prefs.share],favorites:[...prefs.favorites]}));
    const [notice,setNotice]=useState('');
    const rows=verifiedProfileShareRows(draft,strength);
    const toggle=id=>setDraft(old=>({...old,share:old.share.includes(id)?old.share.filter(x=>x!==id):[...old.share,id]}));
    const favorite=(index,value)=>setDraft(old=>{const f=[...old.favorites];f[index]=value;return {...old,favorites:f.filter(Boolean)};});
    const changed=JSON.stringify(draft.share)!==JSON.stringify(prefs.share)||JSON.stringify(draft.favorites)!==JSON.stringify(prefs.favorites);
    const choices=[...EXERCISES].sort((a,b)=>a.name.localeCompare(b.name));
    const coverage=strength?.historyCoverage?.scope==='replay_history_only'?'Partial verified training history':'Available verified training history';
    const save=()=>{const result=onSave(draft.share,draft.favorites);setNotice(result?'Share choices saved on this device.':'Unable to save share choices. Previous choices retained.');};
    return h('section',{'data-verified-profile-share':true,className:'wpb-profile-card-editor'},
        h('h3',null,'Customize share card'),
        h('p',{className:'wpb-rewrite-support'},'Only the previewed fields are exported. Body details, workout logs and private equipment IDs are not included. '+coverage+'.'),
        h('div',{className:'wpb-profile-share-toggles wpb-profile-chip-row',role:'group','aria-label':'Show on card'},
            PROFILE_SHARE_CHOICES.map(c=>h(UiChoice,{key:c.id,kind:'filter',selected:draft.share.includes(c.id),
                disabled:busy||draft.share.includes(c.id)&&draft.share.length===1,onClick:()=>toggle(c.id),'data-profile-share-choice':c.id},c.label))),
        draft.share.includes('favorites')&&h('div',{className:'wpb-profile-card-favorites'},
            [0,1,2].map(i=>h('label',{key:i},'Favorite lift '+(i+1),h(UiField,{as:'select',value:draft.favorites[i]??'',disabled:busy,
                'data-profile-favorite':i,onChange:e=>favorite(i,e.target.value)},h('option',{value:''},'Choose a lift'),
                draft.favorites[i]&&!choices.some(e=>e.id===draft.favorites[i])&&h('option',{value:draft.favorites[i]},label(draft.favorites[i])+' (saved)'),
                choices.filter(e=>!draft.favorites.includes(e.id)||draft.favorites[i]===e.id).map(e=>h('option',{key:e.id,value:e.id},e.name)))))),
        h(ProfileShareCard,{rows}),
        action('Save share choices',save,busy||!changed,'tonal'),
        action('Download profile card',()=>{try{setNotice(exportProfileCard({rows,prefs:{...prefs,...draft},theme:palette,coverage})?'Profile image offered for download.':'Image export unavailable.');}catch{setNotice('Image export unavailable.');}},busy,'primary'),
        action('Close share card',onClose,busy,'text'),
        notice&&h('p',{role:'status'},notice));
}
function RewriteProfileOverview({dashboard,strength,palette,busy,onEdit,onStrength,onReload}){
    const [prefs,setPrefs]=useState(readProfilePrefs),[showAchievements,setShowAchievements]=useState(false),[detail,setDetail]=useState(null);
    const [editingName,setEditingName]=useState(false),[draftName,setDraftName]=useState(prefs.cardName),[nameError,setNameError]=useState('');
    const [sharing,setSharing]=useState(false);
    const saveShare=(share,favorites)=>{const result=saveProfileShareChoices(share,favorites);if(result.persisted)setPrefs(result.value);return result.persisted;};
    const submitName=e=>{
        e.preventDefault();if(busy)return;
        const result=saveProfileCardName(draftName);
        if(result.persisted){setPrefs(result.value);setEditingName(false);setNameError('');}
        else setNameError('Could not save your display name. The previous name is unchanged.');
    };
    const p=dashboard.profile,a=strength?.achievements,standard=strength?.standards;
    const score=standard?.status==='strength_standards_ready'&&Number.isFinite(standard.overall)
        ?{overall:standard.overall,level:standard.overallLevel}:null;
    const ms=a?.milestones?.map(m=>({...m,cat:m.category,desc:m.description}));
    return h('section',{className:'wpb-profile wpb-profile-inner','aria-label':'Your profile','data-original-profile':true},
        h(OriginalProfileIdentity,{cardName:prefs.cardName,bodyLabel:p.bodyWeight?profileMass(p.bodyWeight):'Bodyweight not set',
            ageLabel:Number.isFinite(p.age)&&p.age>0?'Age '+Math.round(p.age):null,onEdit,editLabel:'Edit body details',editDialog:false,disabled:busy||dashboard.activeWorkout,
            onShare:strength?()=>setSharing(old=>!old):undefined,
            nameAction:!editingName&&action('Edit display name',()=>{setDraftName(prefs.cardName);setNameError('');setEditingName(true);},busy,'text',{'data-profile-edit-name':true})}),
        editingName&&h('form',{'data-profile-name-editor':true,onSubmit:submitName},
            h('label',null,'Display name',h(UiField,{value:draftName,maxLength:60,disabled:busy,onChange:e=>setDraftName(e.target.value)})),
            h('p',{className:'wpb-profile-card-caption'},'Saved on this device only. Leave blank to use Your profile. Training data is not changed.'),
            nameError&&h('p',{role:'status'},nameError),
            action('Save display name',undefined,busy,'primary',{type:'submit'}),
            action('Cancel name edit',()=>{setEditingName(false);setNameError('');},busy,'text',{type:'button'})),
        sharing&&strength&&h(VerifiedProfileShare,{prefs,strength,palette,busy,onSave:saveShare,onClose:()=>setSharing(false)}),
        h(OriginalProfileStrength,{hasBodyweight:!!p.bodyWeight,sscore:score,onSettings:onEdit,onStrength,disabled:busy,
            unavailableReason:standard?.reason?label(standard.reason):undefined}),
        a?.status==='achievements_ready'&&ms&&a.level
            ?h(OriginalProfileMilestones,{ms,lvl:a.level,palette,showAchievements,setShowAchievements,setDetail,coverage:a.coverage})
            :h('div',null,h('p',{role:'status'},'Verified level and achievements have not been loaded.'),action('Load strength and achievements',onReload,busy)),
        h(AchievementDetailSheet,{m:detail,onClose:()=>setDetail(null)}));
}
// Plot only the controller's dated observations; no interpolation across gaps,
// no derived health assessment, and no invented date for a manual override.
function ProfileObservationChart({rows,title,unit,chartId}){
    const [windowSize,setWindowSize]=useState('all'),[inspected,setInspected]=useState(null);
    const available=rows.filter(r=>Number.isFinite(r.value)&&Number.isFinite(new Date(r.observedAt).getTime()));
    if(!available.length)return h('p',{'data-profile-chart-empty':chartId},'No dated observations to chart.');
    const observations=windowSize==='all'?available:available.slice(-Number(windowSize));
    const chosen=observations.find(r=>r.measurementId===inspected)??observations.at(-1);
    const values=observations.map(r=>r.value),times=observations.map(r=>r.observedAt);
    const low=Math.min(...values),high=Math.max(...values),first=Math.min(...times),last=Math.max(...times);
    const x=at=>last===first?160:24+272*(at-first)/(last-first);
    const y=value=>high===low?59:100-80*(value-low)/(high-low);
    const date=at=>new Date(at).toLocaleDateString();
    const format=value=>profileNumber(value)+' '+unit;
    return h('div',{'data-profile-observation-chart':chartId},
        h('p',null,'Latest dated observation: '+format(available.at(-1).value)+' · '+date(available.at(-1).observedAt)),
        h('label',null,'Chart observations',h(UiField,{as:'select',value:windowSize,'data-profile-chart-window':true,onChange:e=>{setWindowSize(e.target.value);setInspected(null);}},
            [['all','All observations'],['20','Latest 20'],['10','Latest 10'],['5','Latest 5'],['1','Latest observation']].map(([id,text])=>h('option',{key:id,value:id},text)))),
        h('p',{'data-profile-chart-count':observations.length},'Showing '+observations.length+' of '+available.length+' dated observations.'),
        h('svg',{viewBox:'0 0 320 120',width:'100%',role:'img','aria-label':title+' — dated observations in '+unit},
            h('path',{d:'M24 20 V100 H296',stroke:'currentColor',opacity:.25,fill:'none'}),
            observations.map(r=>h('circle',{key:r.measurementId,cx:x(r.observedAt),cy:y(r.value),r:r.measurementId===chosen.measurementId?6:4,fill:'currentColor',
                'data-profile-chart-point':r.measurementId,'data-observation-at':r.observedAt,'data-observation-value':r.value},
                h('title',null,date(r.observedAt)+' · '+format(r.value))))),
        h('label',null,'Inspect observation',h(UiField,{as:'select',value:chosen.measurementId,'data-profile-chart-inspect':true,onChange:e=>setInspected(e.target.value)},
            observations.map(r=>h('option',{key:r.measurementId,value:r.measurementId},new Date(r.observedAt).toLocaleString()+' · '+format(r.value))))),
        h('p',{role:'status','data-profile-chart-selected':chosen.measurementId,'data-profile-selected-at':chosen.observedAt,'data-profile-selected-value':chosen.value},new Date(chosen.observedAt).toLocaleString()+' · '+format(chosen.value)),
        h('p',{className:'wpb-rewrite-support'},date(first)+(first===last?'':' – '+date(last))+' · '+format(low)+(low===high?'':' – '+format(high))+' · '+observations.length+' observations. Missing dates are not interpolated. Journal totals and summaries are unchanged by the chart window.'),
        h('details',null,h(UiSummary,{variant:'disclosure'},'View exact observation values'),
            h('table',null,h('thead',null,h('tr',null,h('th',{scope:'col'},'Date'),h('th',{scope:'col'},'Value'))),
                h('tbody',null,observations.map(r=>h('tr',{key:r.measurementId},h('td',null,new Date(r.observedAt).toLocaleString()),h('td',null,format(r.value))))))));
}
// Explicit local export of one dated observation series. Preserve the
// raw recorded units and the controller's exact conversion, not chart
// rounded labels, scalar profile overrides or unrelated profile events.
function BodyJournalExport({dashboard:d,busy}){
    const [scope,setScope]=useState(''),[prepared,setPrepared]=useState(null),[error,setError]=useState('');
    const choices=[...(d.weight.rows.length?[{id:'weight',title:'Bodyweight',kind:'bodyweight',site:null,unit:d.displayUnit,rows:d.weight.rows,raw:d.profile.weights}]:[]),
        ...d.measurements.filter(m=>m.rows.length).map(m=>({id:'site:'+m.site,title:label(m.site),kind:'body_measurement',site:m.site,unit:m.displayUnit,
            rows:m.rows,raw:d.profile.bodyMeasurements.filter(r=>r.site===m.site)}))];
    const selected=choices.find(c=>c.id===scope);
    const current=prepared?.revision===d.workspaceRevision&&prepared?.scope===scope&&prepared?.unit===selected?.unit;
    const prepare=()=>{
        if(busy||!selected)return;
        setPrepared(null);setError('');
        const raw=new Map(selected.raw.map(r=>[r.measurementId,r]));
        if(raw.size!==selected.rows.length){setError('The observation series could not be matched to its saved records.');return;}
        const observations=[];
        for(const row of selected.rows){
            const source=raw.get(row.measurementId),value=source?.mass??source?.measurement;
            if(!source||source.observedAt!==row.observedAt||!Number.isFinite(value?.value)||!Number.isFinite(row.value)||row.unit!==selected.unit){
                setError('The observation series could not be matched to its saved records.');return;
            }
            observations.push({observedAt:row.observedAt,recordedValue:value.value,recordedUnit:value.unit,displayValue:row.value,displayUnit:row.unit});
        }
        const snapshot={format:'pursuit-iron-body-journal-v1',series:{kind:selected.kind,site:selected.site,displayUnit:selected.unit},observations};
        setPrepared({revision:d.workspaceRevision,scope,unit:selected.unit,bytes:JSON.stringify(snapshot,null,2)});
    };
    return h('details',{'data-body-journal-export':true},h(UiSummary,{variant:'disclosure'},'Export body observations'),
        h('p',null,'Choose one observation series to save locally as JSON. All saved dated observations in that series are included, regardless of the chart window.'),
        h('p',{className:'wpb-rewrite-support'},'This unencrypted file contains personal measurement values and dates. It excludes your name, age, other measurements, workouts, notes and profile settings. It is not a restorable backup.'),
        h('label',null,'Observation series',h(UiField,{as:'select',value:scope,disabled:busy,'data-body-export-scope':true,onChange:e=>{setScope(e.target.value);setPrepared(null);setError('');}},
            h('option',{value:''},'Choose a series'),choices.map(c=>h('option',{key:c.id,value:c.id},c.title)))),
        selected&&h('p',{role:'status','data-body-export-count':selected.rows.length},selected.rows.length+' dated observations · '+selected.unit),
        !choices.length&&h('p',null,'No dated observations are available to export.'),
        action('Prepare body observation export',prepare,busy||!selected,'tonal'),
        error&&h('p',{role:'status'},error),
        current&&!busy&&h('div',{'data-body-export-ready':true},
            h(BackupDownload,{bytes:prepared.bytes,name:'pursuit-iron-body-journal.json',caption:'Download body observations',actionVariant:'tonal'}),
            action('Discard body observation export',()=>setPrepared(null),busy,'text')));
}
function ProfileDashboard({dashboard:d,busy,onReview,review,onAccept,onCancel,onUnit,bodyOnly=false}){
    const p=d.profile,locked=busy||!!review||d.activeWorkout;
    const observed=(r,kind)=>h('div',{key:r.measurementId,'data-profile-observation-id':r.measurementId},
        h('p',null,new Date(r.observedAt).toLocaleString()+' · '+(r.site?label(r.site)+' · ':'')+profileMass(r.mass??r.measurement)),
        h('details',null,h('summary',null,'Correct observation'),
            h(ProfileObservationForm,{key:r.eventId,row:r,kind,busy:locked,onReview}),
            action('Review removal',()=>onReview('remove_'+kind,{measurementId:r.measurementId},r.eventId),locked)));
    return h('div',{'data-profile-dashboard':true},
        d.activeWorkout&&h('p',null,'Finish the active workout before changing profile data.'),
        !bodyOnly&&section('Athlete profile',h('div',null,
            h('p',{'data-current-bodyweight':true},'Current bodyweight: '+profileMass(p.bodyWeight)),
            h('p',null,'Source: '+label(p.bodyWeightSource??'Not recorded')),
            h(ProfileSettingsForm,{key:p.profileEventId??'new',profile:p,busy:locked,onReview}))),
        section('Bodyweight journal',h('div',null,
            h(ProfileObservationForm,{key:d.workspaceRevision,kind:'weigh_in',defaultUnit:d.displayUnit,busy:locked,onReview}),
            h('label',null,'Trend units',h(UiField,{as:'select',value:d.displayUnit,disabled:locked,onChange:e=>onUnit(e.target.value)},
                ['lb','kg'].map(v=>h('option',{key:v,value:v},v)))),
            h(ProfileObservationChart,{rows:d.weight.rows,title:'Bodyweight history',unit:d.displayUnit,chartId:'weight'}),
            d.weight.summary&&h('p',null,'Average weekly change: '+profileNumber(d.weight.summary.changePerWeek)+' '+d.displayUnit+
                ' ('+profileNumber(d.weight.summary.pctPerWeek)+'%); missing weeks are not interpolated.'),
            !p.weights.length&&h('p',null,'No dated weigh-ins.'),
            h('details',null,h('summary',null,p.weights.length+' recorded weigh-ins'),
                [...p.weights].reverse().map(r=>observed(r,'weigh_in'))))),
        section('Body measurements',h('div',null,
            h(ProfileObservationForm,{key:d.workspaceRevision,kind:'body_measurement',busy:locked,onReview}),
            d.measurements.map(m=>h('details',{key:m.site},
                h('summary',null,label(m.site)+' · '+m.rows.length+' observations'),
                h(ProfileObservationChart,{rows:m.rows,title:label(m.site)+' history',unit:m.displayUnit,chartId:m.site}),
                m.summary&&h('p',null,'Measured change: '+profileNumber(m.summary.change)+' '+m.displayUnit+
                    ' across '+profileNumber(m.summary.elapsedDays)+' days'),
                [...p.bodyMeasurements].reverse().filter(r=>r.site===m.site).map(r=>observed(r,'body_measurement')))))),
        section('Export body journal',h(BodyJournalExport,{key:d.workspaceRevision+':'+d.displayUnit,dashboard:d,busy:locked})),
        review&&section('Review profile change',h(UiReviewBody,{'data-profile-review':true},
            h('p',null,label(review.proposal.request.event.type)),
            h('p',null,'Resulting current bodyweight: '+profileMass(review.proposal.after.bodyWeight)),
            h('p',null,'The existing training plan and recorded workouts stay unchanged.'),
            h('pre',{style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},JSON.stringify(review.proposal.request.event.value,null,2)),
            action('Apply reviewed profile change',onAccept,busy,'primary'),
            action('Cancel profile review',onCancel,busy))));
}
// Drafts are presentation-only. Stable IDs are allocated on creation and
// existing identities are retained even when a gym or variant is retired.
const gymId=()=>crypto.randomUUID();
const gymList=s=>s.split(',').map(v=>v.trim()).filter(Boolean);
function InventoryEditor({stock,disabled,onChange}){
    const q=stock.inventory;
    const field=(name,value,change,type='text')=>h('label',null,name,h(UiField,{type,value,disabled,onChange:e=>change(e.target.value)}));
    const num=(name,k)=>field(name,q[k],v=>onChange({...q,[k]:v===''?null:Number(v)}),'number');
    const [raw,setRaw]=useState(()=>q.kind==='exact'?q.loads.join(', '):['barbell','smith'].includes(q.kind)?q.platePairs.map(p=>p.weight+':'+p.pairs).join(', '):'');
    return h('div',null,
        q.kind==='deferred'?h('p',null,'Stock not configured. Confirm available loads at workout start, or add a verified inventory and assign it to the existing machine. Saved machine identity is retained.'):h('p',null,label(q.kind)+' inventory · '+q.unit),
        q.kind==='grid'&&h('div',null,num('Minimum','minimum'),num('Maximum','maximum'),num('Increment','increment')),
        q.kind==='exact'&&field('Available loads (comma separated)',raw,v=>{
            setRaw(v);onChange({...q,loads:gymList(v).map(Number)});
        }),
        ['barbell','smith'].includes(q.kind)&&h('div',null,num('Effective bar weight','barWeight'),
            field('Plate weight : available pairs',raw,v=>{
                setRaw(v);onChange({...q,platePairs:gymList(v).map(x=>{
                    const [weight,pairs]=x.split(':');return {weight:Number(weight),pairs:pairs===undefined?null:Number(pairs)};
                })});
            })));
}
function AddStockForm({disabled,onAdd}){
    const [name,setName]=useState(''),[kind,setKind]=useState('grid'),[unit,setUnit]=useState('lb');
    return h('form',{'data-add-stock':true,onSubmit:e=>{
        e.preventDefault();if(!name.trim())return;
        const inventory=kind==='grid'?{kind,unit,minimum:5,maximum:100,increment:5}:kind==='exact'?
            {kind,unit,loads:[0]}:{kind,unit,barWeight:kind==='smith'?0:unit==='lb'?45:20,platePairs:[]};
        onAdd({id:gymId(),label:name.trim(),inventory});setName('');
    }},
        h('label',null,'New inventory name',h(UiField,{name:'stockName',value:name,required:true,disabled,onChange:e=>setName(e.target.value)})),
        h(UiField,{as:'select',name:'stockKind',value:kind,disabled,onChange:e=>setKind(e.target.value)},
            ['grid','exact','barbell','smith'].map(v=>h('option',{key:v,value:v},label(v)))),
        h(UiField,{as:'select',value:unit,disabled,onChange:e=>setUnit(e.target.value)},
            ['lb','kg'].map(v=>h('option',{key:v,value:v},v))),
        h('p',null,'New inventory values are editable starting suggestions; verify actual available loads before saving.'),
        action('Add inventory',undefined,disabled||!name.trim(),'tonal',{type:'submit'}));
}
function AddMachineForm({gym,disabled,onAdd,customMovements=[]}){
    const [exercise,setExercise]=useState(''),[query,setQuery]=useState(''),[name,setName]=useState(''),[stock,setStock]=useState('');
    const [attachment,setAttachment]=useState('default'),[angle,setAngle]=useState(''),[pulley,setPulley]=useState('');
    const angleValid=angle===''||validBenchAngle(Number(angle));
    const catalog=[...EXERCISES,...customMovements];
    const choices=catalog.filter(e=>!query||String(e.name??e.id).toLowerCase().includes(query.toLowerCase())).slice(0,50);
    const movement=catalog.find(e=>e.id===exercise),cable=movement?.equipment?.includes('cable')||exercise.startsWith('custom:');
    const bench=movement?.equipment?.includes('bench')||exercise.startsWith('custom:');
    return h('form',{onSubmit:e=>{
        e.preventDefault();if(!exercise||!name.trim()||!stock||!attachment.trim()||!angleValid)return;
        const a=attachment.trim();
        onAdd(exercise,{id:gymId(),label:name.trim(),active:true,stockId:stock,attachments:[a],defaultAttachmentId:a,...(angle!==''?{benchAngleDegrees:Number(angle)}:{}),...(cable&&validPulleyPosition(pulley)?{pulleyPosition:pulley}:{})});
        setName('');setAngle('');setPulley('');
    }},
        h('label',null,'Find movement',h(UiField,{value:query,disabled,onChange:e=>setQuery(e.target.value)})),
        h(UiField,{as:'select',value:exercise,disabled,onChange:e=>{setExercise(e.target.value);setAngle('');setPulley('');}},
            h('option',{value:''},'Choose movement'),
            [...new Map([...choices,...catalog.filter(e=>e.id===exercise)].map(e=>[e.id,e])).values()].map(e=>h('option',{key:e.id,value:e.id},e.name??label(e.id)))),
        h('label',null,'Physical machine / variant name',h(UiField,{value:name,required:true,disabled,onChange:e=>setName(e.target.value)})),
        h(UiField,{as:'select',value:stock,disabled,onChange:e=>setStock(e.target.value)},h('option',{value:''},'Choose inventory'),
            gym.stocks.map(s=>h('option',{key:s.id,value:s.id},s.label))),
        h(AttachmentIdInput,{title:'Attachment ID',value:attachment,required:true,disabled,onChange:setAttachment}),
        bench&&h(BenchAnglePresets,{value:angle,disabled,onChange:setAngle}),
        h('label',null,'Bench angle (optional, degrees)',h(UiField,{type:'number',min:-30,max:90,step:1,value:angle,disabled,onChange:e=>setAngle(e.target.value),'data-new-setup-angle':true})),
        h('p',{className:'wpb-rewrite-support'},'Enter an actual bench setting only if known. Use 0 for flat, negative for decline, or leave blank if not recorded.'),
        cable&&h(PulleyPositionInput,{title:'Pulley position (optional)',value:pulley,disabled,onChange:setPulley,fieldId:'new'}),
        action('Add equipment variant',undefined,disabled||!exercise||!name.trim()||!stock||!attachment.trim()||!angleValid,'tonal',{type:'submit'}));
}
function EquipmentVariant({variant:v,movement:m,gym,disabled,onChange,onDefault,onAddAngle}){
    const [attachment,setAttachment]=useState(''),[angle,setAngle]=useState(''),[pulley,setPulley]=useState('');
    const movement=EXERCISES.find(e=>e.id===m.exerciseId),cable=movement?.equipment?.includes('cable')||m.exerciseId.startsWith('custom:')||validPulleyPosition(v.pulleyPosition);
    return h('div',{'data-gym-variant':v.id},
        h('label',null,'Variant name',h(UiField,{value:v.label,disabled,onChange:e=>onChange({...v,label:e.target.value})})),
        h('p',{'data-registered-bench-angle':v.id},benchAngleLabel(v.benchAngleDegrees)),
        cable&&h('p',{'data-registered-pulley-position':v.id},pulleyPositionLabel(v.pulleyPosition)),
        h('label',null,'Inventory',h(UiField,{as:'select',value:v.stockId,disabled,onChange:e=>onChange({...v,stockId:e.target.value})},
            gym.stocks.map(s=>h('option',{key:s.id,value:s.id},s.label)))),
        h('label',null,'Default attachment',h(UiField,{as:'select',value:v.defaultAttachmentId,disabled,
            onChange:e=>onChange({...v,defaultAttachmentId:e.target.value})},v.attachments.map(a=>h('option',{key:a,value:a},attachmentChoiceLabel(a,v.attachments))))),
        h(AttachmentIdInput,{title:'Additional attachment ID',value:attachment,disabled,onChange:setAttachment}),
        action('Add attachment',()=>{onChange({...v,attachments:[...v.attachments,attachment.trim()]});setAttachment('');},
            disabled||!attachment.trim()||v.attachments.includes(attachment.trim())),
        h('details',null,h('summary',null,'Register another bench angle'),
            h('p',{className:'wpb-rewrite-support'},'Creates a new equipment setup using the same inventory and attachments. Existing history and saved angle are never relabeled.'),
            h(BenchAnglePresets,{value:angle,disabled:disabled||!v.active,onChange:setAngle}),
            h('label',null,'New bench angle (degrees)',h(UiField,{type:'number',min:-30,max:90,step:1,value:angle,disabled,onChange:e=>setAngle(e.target.value),'data-duplicate-setup-angle':v.id})),
            action('Add separate angle setup',()=>{onAddAngle({...v,id:gymId(),active:true,benchAngleDegrees:Number(angle)});setAngle('');},disabled||!v.active||angle===''||!validBenchAngle(Number(angle))||Number(angle)===v.benchAngleDegrees,'tonal')),
        cable&&h('details',null,h('summary',null,'Register another pulley position'),
            h('p',{className:'wpb-rewrite-support'},'Use a separate setup only for a deliberate change in cable position. Small adjustments and exact notch reminders can stay in setup cues.'),
            h(PulleyPositionInput,{title:'New pulley position',value:pulley,disabled,onChange:setPulley,fieldId:v.id}),
            action('Add separate pulley setup',()=>{onAddAngle({...v,id:gymId(),active:true,pulleyPosition:pulley});setPulley('');},disabled||!v.active||!validPulleyPosition(pulley)||pulley===v.pulleyPosition,'tonal')),
        h('p',null,m.defaultId===v.id?'Default variant':v.active?'Available':'Retired (history retained)'),
        v.active&&m.defaultId!==v.id&&action('Make default variant',onDefault,disabled),
        action(v.active?'Retire variant':'Reactivate variant',()=>onChange({...v,active:!v.active}),disabled));
}
function GymDashboard({dashboard:d,busy,review,onReview,onAccept,onCancel,onPlate,plate}){
    const [gyms,setGyms]=useState(()=>structuredClone(d.registry.gyms)),[defaultId,setDefault]=useState(d.registry.defaultGymId);
    const [name,setName]=useState(''),[selected,setSelected]=useState(d.registry.defaultGymId??d.registry.gyms[0]?.id??'');
    const [stockId,setStockId]=useState(''),[targetLoad,setTargetLoad]=useState('');
    const [gymSection,setGymSection]=useState('details');
    const gymReviewAnchor=useRef(null),gymPrepareAction=useRef(null),wasReviewing=useRef(false);
    useEffect(()=>{
        if(busy)return;
        if(review){wasReviewing.current=true;gymReviewAnchor.current?.focus({preventScroll:true});gymReviewAnchor.current?.scrollIntoView({block:'start',behavior:'instant'});}
        else if(wasReviewing.current){wasReviewing.current=false;gymPrepareAction.current?.querySelector('button')?.focus({preventScroll:true});gymPrepareAction.current?.scrollIntoView({block:'center',behavior:'instant'});}
    },[!!review,busy]);
    const g=gyms.find(x=>x.id===selected),locked=busy||!!review||d.activeWorkout;
    const changed=JSON.stringify(gyms)!==JSON.stringify(d.registry.gyms)||defaultId!==d.registry.defaultGymId;
    const panel=(key,title,content)=>h('div',{key,'data-gym-panel':key,id:'gym-panel-'+key,
        hidden:gymSection!==key,style:gymSection!==key?{display:'none'}:undefined},section(title,content));
    const patch=next=>setGyms(old=>old.map(x=>x.id===next.id?next:x));
    const activeGyms=gyms.filter(x=>x.active);
    const updateVariant=(m,v)=>{
        const variants=m.variants.map(x=>x.id===v.id?v:x);
        const defaultId=variants.some(x=>x.id===m.defaultId&&x.active)?m.defaultId:variants.find(x=>x.active)?.id??null;
        patch({...g,movements:g.movements.map(x=>x.exerciseId===m.exerciseId?{...m,variants,defaultId}:x)});
    };
    const savedStock=d.registry.gyms.find(x=>x.id===selected&&x.active)?.stocks.find(s=>s.id===stockId);
    return h('div',{'data-gym-dashboard':true,'data-gym-review-focused':review?'true':undefined},
        h('div',{'data-gym-preparation':true,hidden:!!review},section('Your gyms',h('div',{className:'wpb-rewrite-gym-directory'},
            h('p',{className:'wpb-rewrite-support'},'Choose a saved gym to manage its equipment. Retiring an item keeps its history.'),
            d.activeWorkout&&h('p',null,'Finish your active workout before modifying equipment.'),
            h('div',{className:'wpb-rewrite-gym-selectors','data-gym-selection':true},
                h('label',null,'Edit gym',h(UiField,{as:'select','data-gym-select':true,value:selected,disabled:locked,onChange:e=>{setSelected(e.target.value);setStockId('');}},
                    h('option',{value:''},'Choose gym'),gyms.map(x=>h('option',{key:x.id,value:x.id},x.label+(x.active?'':' (retired)'))))),
                h('label',null,'Default gym',h(UiField,{as:'select',value:defaultId??'',disabled:locked,onChange:e=>setDefault(e.target.value||null)},
                    h('option',{value:''},'None'),activeGyms.map(x=>h('option',{key:x.id,value:x.id},x.label))))),
            g&&h('div',{className:'wpb-rewrite-gym-summary','data-gym-selection-summary':g.id},
                h(UiSectionTitle,{as:'h3'},g.label),
                h('p',{className:'wpb-rewrite-support'},(g.active?'Active gym':'Retired gym')+(defaultId===g.id?' · Default gym':'')),
                h('dl',{className:'wpb-rewrite-review-metrics'},
                    h('div',null,h('dt',null,'Equipment types'),h('dd',null,g.equipment.length)),
                    h('div',null,h('dt',null,'Load inventories'),h('dd',null,g.stocks.length)),
                    h('div',null,h('dt',null,'Active machine setups'),h('dd',null,g.movements.reduce((n,m)=>n+m.variants.filter(v=>v.active).length,0))))),
            h('form',{'data-add-gym':true,className:'wpb-rewrite-gym-add',onSubmit:e=>{
                e.preventDefault();if(!name.trim())return;
                const id=gymId(),next={id,label:name.trim(),active:true,equipment:[],stocks:[],movements:[]};
                setGyms(old=>[...old,next]);if(!defaultId)setDefault(id);setSelected(id);setName('');setStockId('');setGymSection('details');
            }},h('label',null,'New gym name',h(UiField,{name:'gymName',value:name,required:true,disabled:locked,onChange:e=>setName(e.target.value)})),
                action('Add gym',undefined,locked||!name.trim(),'tonal',{type:'submit'})))),
        h('div',{role:'group','aria-label':'Gym settings sections',className:'wpb-split-choices wpb-segmented','data-gym-sections':true},
            ...[['details','Details'],['loads','Loads'],['machines','Machines'],['plates','Plates']].map(([key,title])=>
                h(UiChoice,{key,selected:gymSection===key,disabled:busy||!!review,'data-gym-section':key,
                    'aria-controls':'gym-panel-'+key,onClick:()=>setGymSection(key)},title))),
        g&&panel('details','Selected gym',h('div',null,
            h('label',null,'Gym name',h(UiField,{value:g.label,disabled:locked,onChange:e=>patch({...g,label:e.target.value})})),
            action(g.active?'Retire gym':'Reactivate gym',()=>{
                patch({...g,active:!g.active});
                if(g.active&&defaultId===g.id)setDefault(activeGyms.find(x=>x.id!==g.id)?.id??null);
                if(!g.active&&!defaultId)setDefault(g.id);
            },locked),
            h('p',null,'Equipment capabilities: '+(g.equipment.join(', ')||'Not configured')),
            h('div',null,BUILDER_EQUIPMENT.map(e=>{const id=typeof e==='string'?e:e.id;
                return h('label',{key:id},h(UiField,{type:'checkbox',checked:g.equipment.includes(id),disabled:locked,
                    onChange:ev=>patch({...g,equipment:ev.target.checked?[...g.equipment,id]:g.equipment.filter(x=>x!==id)})}),label(id));
            })))),
        g&&panel('loads','Load inventories',h('div',null,
            h('p',null,'Configure the physical weights available at '+g.label+'. Saved machine assignments retain their exact stock identities.'),
            g.stocks.map(s=>h('details',{key:g.id+':'+s.id,'data-stock-editor':s.id},h(UiSummary,{variant:'disclosure'},s.label),
                h('label',null,'Inventory name',h(UiField,{value:s.label,disabled:locked,onChange:e=>patch({...g,stocks:g.stocks.map(x=>x.id===s.id?{...s,label:e.target.value}:x)})})),
                h(InventoryEditor,{stock:s,disabled:locked,onChange:inventory=>patch({...g,stocks:g.stocks.map(x=>x.id===s.id?{...s,inventory}:x)})}))),
            h(AddStockForm,{key:g.id,disabled:locked,onAdd:s=>patch({...g,stocks:[...g.stocks,s]})}))),
        g&&panel('machines','Movement-specific equipment',h('div',null,
            h('p',null,'Keep separate machine and attachment identities for accurate progression.'),
            g.movements.map(m=>h('details',{key:g.id+':'+m.exerciseId},h(UiSummary,{variant:'disclosure'},(d.customMovementNames?.find(x=>x.id===m.exerciseId)?.name??label(m.exerciseId))+(d.customMovementNames?.find(x=>x.id===m.exerciseId)?.archived?' (archived)':'')+' · '+m.variants.length+' variants'),
                m.variants.map(v=>h(EquipmentVariant,{key:v.id,variant:v,movement:m,gym:g,disabled:locked,
                    onChange:next=>updateVariant(m,next),onAddAngle:next=>patch({...g,movements:g.movements.map(x=>x.exerciseId===m.exerciseId?{...m,variants:[...m.variants,next]}:x)}),onDefault:()=>patch({...g,movements:g.movements.map(x=>x.exerciseId===m.exerciseId?{...m,defaultId:v.id}:x)})})))),
            h(AddMachineForm,{key:g.id,gym:g,disabled:locked,customMovements:d.customMovements??[],onAdd:(exerciseId,v)=>{
                const m=g.movements.find(x=>x.exerciseId===exerciseId);
                patch({...g,movements:m?g.movements.map(x=>x===m?{...m,variants:[...m.variants,v],defaultId:m.defaultId??v.id}:x):
                    [...g.movements,{exerciseId,variants:[v],defaultId:v.id}]});
            }}))),
        !g&&gymSection!=='plates'&&h('p',{role:'status'},'Choose or add a gym to configure its equipment.'),
        changed&&h('p',{role:'status','data-gym-unsaved':true},'Unsaved gym changes · review all changes together before applying.'),
        h('div',{ref:gymPrepareAction},action('Review gym changes',()=>onReview({gyms,defaultGymId:defaultId,registryRevision:d.registry.revision}),locked||!changed,'primary')),
        panel('plates','Plate calculator',h('div',null,
            h('p',null,'Uses saved bar or Smith inventory. Unreachable targets show the nearest available lower and higher loads.'),
            h('label',null,'Saved bar inventory',h(UiField,{as:'select','data-plate-stock':true,value:stockId,disabled:busy,onChange:e=>setStockId(e.target.value)},h('option',{value:''},'Choose saved bar inventory'),
                (d.registry.gyms.find(x=>x.id===selected&&x.active)?.stocks??[]).filter(s=>['barbell','smith'].includes(s.inventory.kind)).map(s=>h('option',{key:s.id,value:s.id},s.label)))),
            h('label',null,'Target total load',h(UiField,{'data-plate-target':true,type:'number',min:0,step:'.01',value:targetLoad,disabled:busy,onChange:e=>setTargetLoad(e.target.value)})),
            action('Calculate plates',()=>onPlate({gymId:selected,stockId,target:Number(targetLoad)}),busy||!savedStock||targetLoad===''),
            plate?.status==='plate_loading_review'&&plate.gymId===selected&&plate.stockId===stockId&&plate.target===Number(targetLoad)&&
                h('div',{'data-plate-result':true},h('p',null,plate.exact?'Exact load available':'Exact load unavailable'),
                    [ ['At or below',plate.atOrBelow],['Next above',plate.nextAbove] ].map(([title,row])=>h('div',{key:title},
                        h('p',null,title+': '+(row?row.total+' '+plate.unit:'Unavailable')),
                        row&&h('p',null,'Each side: '+(row.perSide.map(p=>p.count+' × '+p.weight).join(', ')||'No plates')))))))),
        review&&section('Review equipment changes',h(UiReviewBody,{'data-gym-review':true,ref:gymReviewAnchor,tabIndex:-1,role:'region','aria-label':'Review equipment changes'},
            h('div',{className:'wpb-rewrite-gym-review-summary'},h('h3',null,'Your equipment update'),
                h('dl',{className:'wpb-rewrite-review-metrics'},h('div',null,h('dt',null,'Gyms'),h('dd',null,d.registry.gyms.length+' → '+review.proposal.registry.gyms.length)),h('div',null,h('dt',null,'Default gym'),h('dd',null,review.proposal.registry.gyms.find(x=>x.id===review.proposal.registry.defaultGymId)?.label??'None')))),
            h('p',null,'Future workouts use approved inventory. Existing workout history and issued plans remain unchanged.'),
            h('p',{className:'wpb-rewrite-support'},'Every movement in a new workout must have a configured active equipment variant. An incomplete registry can prevent workout start.'),
            h('details',null,h(UiSummary,{variant:'disclosure'},'Exact registry review'),h('p',null,review.proposal.registry.gyms.length+' gyms · registry revision '+review.proposal.registry.revision)),
            action('Apply reviewed gym changes',onAccept,busy,'primary'),action('Cancel gym review',onCancel,busy,'text'))));
}
function InjuryReportForm({entry=null,busy,onReview}){
    const saved=entry?.report;
    const [region,setRegion]=useState(saved?.region??(saved?.part?'part:'+saved.part:'shoulder'));
    const [side,setSide]=useState(saved?.side??'unspecified'),[level,setLevel]=useState(saved?.level??'sore');
    const [impact,setImpact]=useState(saved?.impact??defaultInjuryImpact('sore'));
    const [note,setNote]=useState(saved?.note??''),[onset,setOnset]=useState(saved?.onset??'');
    const choose=(title,value,values,set,name)=>h('label',null,title,h(UiField,{as:'select',name,value,disabled:busy,onChange:e=>set(e.target.value)},
        values.map(v=>h('option',{key:v,value:v},label(v)))));
    return h('form',{'data-injury-form':entry?.injuryId??'new',onSubmit:e=>{
        e.preventDefault();
        onReview({action:'report',...(entry?{injuryId:entry.injuryId,previousEventId:entry.id}:{}),
            report:{region:region.startsWith('part:')?null:region,...(region.startsWith('part:')?{part:region.slice(5)}:{}),
                side,level,impact,note,onset:onset||null}});
    }},
        choose('Area',region,[...Object.keys(INJURY_REGIONS),...new Set(Object.values(INJURY_REGIONS).flat().map(p=>'part:'+p))],setRegion,'region'),
        choose('Side',side,['left','right','both','unspecified'],setSide,'side'),
        choose('Reported severity',level,['twinge','sore','sharp'],v=>{setLevel(v);setImpact(defaultInjuryImpact(v));},'level'),
        choose('Training restriction',impact,['monitor','reduce','skip'],setImpact,'impact'),
        h('label',null,'Onset date (optional)',h(UiField,{type:'date',value:onset,disabled:busy,onChange:e=>setOnset(e.target.value)})),
        h('label',null,'Training notes',h(UiField,{as:'textarea',name:'note',maxLength:4000,value:note,disabled:busy,onChange:e=>setNote(e.target.value)})),
        h('p',null,'This is an athlete-reported training restriction, not a diagnosis or clearance to exercise.'),
        action(entry?'Review updated report':'Review injury report',undefined,busy,'primary',{type:'submit'}));
}
function InjuryDashboard({dashboard:d,busy,review,adjustment,onReview,onAccept,onCancel,onAdjust,onApply,onCancelAdjustment}){
    const [selected,setSelected]=useState([]);
    const locked=busy||!!review||!!adjustment;
    const restrictions=d.restrictions;
    const eligible=restrictions?.status==='injury_restrictions_review'?restrictions.slots.filter(s=>
        s.impact!=='monitor'&&!s.structuredProtocolReviewRequired&&
        (s.proposedSkipRowIds.length||s.impact==='skip'&&s.pendingWarmupRowIds.length)):[];
    const selectedIds=selected.filter(id=>eligible.some(s=>s.slotId===id));
    return h('div',{'data-injury-dashboard':true},
        section('Injury and recovery journal',h('div',null,
            h('p',null,'Log symptoms and your chosen training restrictions. Seek medical advice for significant, persistent or worsening symptoms.'),
            h(InjuryReportForm,{key:d.workspaceRevision,busy:locked,onReview}),
            !d.reports.length&&h('p',null,'No injury reports recorded.'),
            d.reports.map(r=>h(UiCard,{key:r.injuryId,'data-injury-entry':r.injuryId,className:'wpb-rewrite-card'},
                h('h3',null,r.action==='report'?label(r.report.region??r.report.part)+' · '+label(r.report.side):'Resolved report'),
                h('p',null,r.action==='report'?label(r.report.level)+' · '+label(r.report.impact):'Marked resolved by athlete'),
                r.report?.note&&h('p',null,r.report.note),
                r.action==='report'&&h('details',null,h('summary',null,'Update restriction'),
                    h(InjuryReportForm,{key:r.id,entry:r,busy:locked,onReview}),
                    action('Mark resolved',()=>onReview({action:'resolve',injuryId:r.injuryId,previousEventId:r.id}),locked)),
                action('Remove from journal view',()=>onReview({action:'remove',injuryId:r.injuryId,previousEventId:r.id}),locked))))),
        review&&section('Review injury change',h(UiReviewBody,{'data-injury-review':true},
            h('p',null,label(review.proposal.request.event.action)+' · '+review.proposal.active.length+' active restrictions after approval'),
            h('p',null,'Reporting does not automatically remove sets or change a prescription. Removal hides the report but preserves its audit history.'),
            action('Apply reviewed injury change',onAccept,busy,'primary'),action('Cancel report review',onCancel,busy))),
        section('Current workout restrictions',h('div',null,
            !d.activeWorkout&&h('p',null,'Open a workout to review affected exercises.'),
            d.activeWorkout&&restrictions?.status!=='injury_restrictions_review'&&h('p',null,label(restrictions?.reason??'Restriction review unavailable')),
            restrictions?.status==='injury_restrictions_review'&&h('div',null,
                !restrictions.slots.length&&h('p',null,'No catalog area matches. This is not a medical safety assessment.'),
                restrictions.unknownExerciseIds.length>0&&h('p',null,'Unknown catalog coverage: '+restrictions.unknownExerciseIds.map(label).join(', ')),
                restrictions.slots.map(s=>h('div',{key:s.slotId},
                    h('h3',null,label(s.exerciseId)+' · '+label(s.impact)),
                    h('p',null,s.completedWorkingSets+' completed · '+s.pendingWorkingSets+' pending · '+s.proposedRemainingWorkingSets+' proposed remaining'),
                    s.structuredProtocolReviewRequired&&h('p',null,'Structured protocol requires separate review; no automatic changes.'),
                    eligible.some(v=>v.slotId===s.slotId)&&h('label',null,h(UiField,{type:'checkbox',checked:selectedIds.includes(s.slotId),disabled:locked,
                        onChange:e=>setSelected(old=>e.target.checked?[...new Set([...old,s.slotId])]:old.filter(v=>v!==s.slotId))}),'Select affected exercise'))),
                action('Review selected workout adjustments',()=>onAdjust({action:'apply',slotIds:selectedIds}),locked||!selectedIds.length),
                d.undoOperationId&&action('Review undo of latest injury adjustment',()=>onAdjust({action:'undo',sourceOperationId:d.undoOperationId}),locked)),
            adjustment&&h(UiReviewBody,{'data-injury-adjustment-review':true},
                h('p',null,label(adjustment.proposal.action)+' · '+adjustment.proposal.rowIds.length+' exact workout rows'),
                h('p',null,'Completed sets stay unchanged. Only the reviewed pending or skipped rows are changed.'),
                action('Apply reviewed workout adjustment',onApply,busy,'primary'),action('Cancel adjustment review',onCancelAdjustment,busy)))));
}
function HistoryActualEditor({row,busy,onReview}){
    return h('form',{'data-history-edit':row.id,onSubmit:e=>{
        e.preventDefault();
        const f=new FormData(e.currentTarget),load=f.get('load'),reps=f.get('reps'),rir=f.get('rir');
        if(load===null||load===''||reps===null||reps==='')return;
        onReview({load:Number(load),reps:Number(reps),rir:rir===''?null:Number(rir)});
    }},
        h('label',null,'Actual load ('+row.actual.unit+')',h(UiField,{name:'load',type:'number',min:0,step:'0.01',
            required:true,disabled:busy,defaultValue:row.actual.load})),
        h('label',null,'Actual reps',h(UiField,{name:'reps',type:'number',min:1,max:100,step:1,
            required:true,disabled:busy,defaultValue:row.actual.reps})),
        h('label',null,'Actual RIR',h(UiField,{name:'rir',type:'number',min:0,max:10,step:1,
            disabled:busy,defaultValue:row.actual.rir??''})),
        action('Review correction',undefined,busy,'tonal',{type:'submit'}));
}
function BackupDownload({bytes,name,onOffered,caption='Download encrypted backup',mediaType='application/json',actionVariant=null}){
    const [url,setUrl]=useState(null);
    useEffect(()=>{
        if(!bytes){setUrl(null);return;}
        const next=URL.createObjectURL(new Blob([bytes],{type:mediaType}));
        setUrl(next);return ()=>URL.revokeObjectURL(next);
    },[bytes,mediaType]);
    return url?(actionVariant?h(UiAction,{as:'a',variant:actionVariant,href:url,download:name,onClick:onOffered},caption):h('a',{href:url,download:name,onClick:onOffered},caption)):null;
}
// Snapshot export only. Calendar dates are already owned by the reviewed
// plan. No flexible-date invention, background alarm, or schedule writer.
function TrainingCalendarExport({view,revision,busy,onSchedule}){
    const [horizon,setHorizon]=useState(14),[prepared,setPrepared]=useState(null),[error,setError]=useState(''),[preparing,setPreparing]=useState(false);
    const [mode,setMode]=useState('all_day'),[time,setTime]=useState(''),[duration,setDuration]=useState(60),[alarm,setAlarm]=useState('none');
    const generation=useRef(0);
    const plan=view?.plan,today=view?.calendar?.today;
    const strict=!!plan?.calendar&&scheduleMode(plan.calendar)==='strict'&&dayNumber(today)!==null&&validateCalendar(plan);
    useEffect(()=>()=>{generation.current++;},[]);
    const end=strict?addCalendarDays(today,horizon-1):null;
    const rows=strict&&end?plan.calendar.entries.filter(e=>e.status==='planned'&&e.date>=today&&e.date<=end&&addCalendarDays(e.date,1)!==null):[];
    const validTime=mode==='all_day'||/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(time);
    const optionsKey=JSON.stringify([horizon,mode,time,duration,alarm]);
    const current=strict&&rows.length>0&&prepared?.revision===revision&&prepared?.planId===plan?.id&&prepared?.optionsKey===optionsKey&&prepared?.today===today;
    const changeOption=(setter,value)=>{generation.current++;setter(value);setPrepared(null);setError('');setPreparing(false);};
    const prepare=async()=>{
        if(!strict||busy||preparing||!rows.length||!validTime)return;
        const request=++generation.current;setPreparing(true);setError('');setPrepared(null);
        try{
            const result=await prepareCalendarFile(plan,{today,horizon,stampMs:Date.now(),mode,
                ...(mode==='timed'?{time,durationMinutes:duration,alarmMinutes:alarm==='none'?null:Number(alarm)}:{})});
            if(request===generation.current){
                if(result.status==='calendar_file_ready')setPrepared({revision,planId:plan.id,optionsKey,today,bytes:result.bytes});
                else setError('Could not prepare the calendar file. No schedule changes were made.');
            }
        }catch{if(request===generation.current)setError('Could not prepare the calendar file. No schedule changes were made.');}
        finally{if(request===generation.current)setPreparing(false);}
    };
    return h('div',{'data-training-calendar-export':true},
        h('p',null,'Export upcoming dated workouts as all-day calendar events, or choose a start time and optional calendar alert.'),
        h('p',{className:'wpb-rewrite-support'},'This is a local snapshot, not a live calendar sync or background reminder. Re-export after changing your schedule; remove outdated imported events in your calendar. Only generic workout titles, dates and your selected time settings are included.'),
        !strict?h('p',{'data-calendar-export-unavailable':true},'A verified strict schedule is required. Flexible training has no assigned dates.'):
            h('div',null,
                h('label',null,'Calendar range',h(UiField,{as:'select',value:horizon,disabled:busy||preparing,onChange:e=>changeOption(setHorizon,Number(e.target.value))},
                    [7,14,30].map(n=>h('option',{key:n,value:n},n+' days')))),
                h('label',null,'Calendar event type',h(UiField,{as:'select',value:mode,disabled:busy||preparing,'data-calendar-export-mode':true,onChange:e=>changeOption(setMode,e.target.value)},
                    h('option',{value:'all_day'},'All day'),h('option',{value:'timed'},'Choose a workout time'))),
                mode==='timed'&&h('div',{'data-calendar-timed-options':true},
                    h('label',null,'Local start time',h(UiField,{type:'time',value:time,disabled:busy||preparing,'data-calendar-export-time':true,onChange:e=>changeOption(setTime,e.target.value)})),
                    h('label',null,'Calendar event length',h(UiField,{as:'select',value:duration,disabled:busy||preparing,'data-calendar-export-duration':true,onChange:e=>changeOption(setDuration,Number(e.target.value))},
                        [30,60,90,120].map(n=>h('option',{key:n,value:n},n+' minutes')))),
                    h('label',null,'Calendar alert',h(UiField,{as:'select',value:alarm,disabled:busy||preparing,'data-calendar-export-alarm':true,onChange:e=>changeOption(setAlarm,e.target.value)},
                        h('option',{value:'none'},'No alert'),h('option',{value:'0'},'At start time'),[15,30,60].map(n=>h('option',{key:n,value:String(n)},n+' minutes before')))),
                    h('p',{className:'wpb-rewrite-support'},'Uses the same local clock time for each exported date. Your importing calendar chooses the time zone and whether to deliver alerts. Event length is only for your calendar; it does not change the workout.')),
                h('p',{'data-calendar-export-count':rows.length,role:'status'},rows.length+' upcoming planned workouts'),
                rows.length>0&&h('details',null,h('summary',null,'View export dates'),h('ul',null,rows.map(e=>h('li',{key:e.id,'data-calendar-export-date':e.date},e.date)))),
                action('Prepare calendar file',prepare,busy||preparing||rows.length===0||!validTime,'tonal'),
                error&&h('p',{role:'status'},error),
                current&&h('div',{'data-calendar-export-ready':true},
                    h('p',{role:'status'},'Calendar file prepared. Download and import it into your calendar app.'),
                    h(BackupDownload,{bytes:prepared.bytes,name:'pursuit-iron-training.ics',caption:'Download training calendar',mediaType:'text/calendar;charset=utf-8',actionVariant:'primary'}),
                    action('Discard calendar file',()=>setPrepared(null),busy,'text'))),
        action('Manage training schedule',onSchedule,busy,'text'));
}

// Explicitly allowlisted local support metadata. No names, exercise
// prescriptions, workout IDs, receipts, loads, backup bytes or device IDs.
// Reuse the existing download lifecycle; no network or training write.
function LocalDiagnostics({screen,busy}){
    const [prepared,setPrepared]=useState(null);
    const revision=screen?.workspaceRevision;
    const current=prepared?.revision===revision?prepared:null;
    const prepare=()=>{
        if(!screen||!Number.isSafeInteger(revision))return;
        const plans=screen.library??[],view=screen.view;
        const report={schemaVersion:1,product:'Pursuit Iron',authority:'rewritten',
            workspaceRevision:revision,policyVersion:view?.plan?.policyVersion??null,
            counts:{plans:plans.length,plannedWeeks:plans.reduce((n,p)=>n+p.plannedWeeks,0),
                issuedWeeks:plans.reduce((n,p)=>n+p.issuedWeeks,0),completedWeeks:plans.reduce((n,p)=>n+p.completedWeeks,0)},
            activeWorkout:screen.selectionLocked===true,selectedPlan:!!screen.selectedPlanId,
            archiveReference:screen.hasArchivedConstructionReference===true};
        setPrepared({revision,bytes:JSON.stringify(report,null,2)});
    };
    return h('div',{'data-local-diagnostics':true},
        h('h3',null,'Local diagnostics'),
        h('p',{className:'wpb-rewrite-support'},'Export workspace status and counts for troubleshooting. This report excludes exercise names, workout history, loads, account information and backup contents. Nothing is sent automatically.'),
        action('Prepare diagnostic report',prepare,busy||!screen,'tonal'),
        current&&h('div',{'data-diagnostic-report-ready':true},
            h(BackupDownload,{bytes:current.bytes,name:'pursuit-iron-diagnostics.json',caption:'Download diagnostic report'}),
            action('Discard report',()=>setPrepared(null),busy,'text')));
}
// Small offline smoke test of the actual rewritten pure authorities.
// All inputs are deliberately synthetic; no store, controller or network
// is passed to this component. A passing result is not release certification.
function EngineMethodology({busy}){
    const [result,setResult]=useState(null),[extended,setExtended]=useState(null);
    const run=()=>{
        const inventory={kind:'exact',unit:'lb',loads:[20]};
        const identity={exerciseId:'self-test-exercise',slotId:'self-test-slot',gymId:'self-test-gym',equipmentInstanceId:'self-test-equipment',attachmentId:'none'};
        const ctx={phase:'hypertrophy_accumulation',method:'dynamic',sets:2,reps:[8,12],rir:2};
        const base={identity,prescription:ctx,progressionContext:ctx,loadingMode:'external_load',asOf:2000,inventory,history:[]};
        const receipt={receiptId:'synthetic-self-test-receipt',identity,unit:'lb',verified:true,completed:true,completedAt:1000,
            plannedWorkingSets:2,progressionContext:ctx,sets:[1,2].map(position=>({position,status:'performed',load:20,reps:12,rir:2}))};
        const checks=[
            ['exact-stock','Exact physical stock',()=>{const r=resolveLoadInventory(inventory);return r.status==='inventory_ready'&&r.unit==='lb'&&r.loads.length===1&&r.loads[0]===2000&&nextLoadAbove(r.loads,2000)===null;}],
            ['unregistered-stock','Unregistered weight refusal',()=>{const r=reviewProgression({...base,calibrationLoad:25});return r.status==='progression_unresolved'&&r.reason==='CALIBRATION_REQUIRED';}],
            ['calibration','Explicit starting load',()=>{const r=reviewProgression({...base,calibrationLoad:20});return r.status==='progression_review'&&r.referenceId===null&&r.targets.length===2&&r.targets.every(t=>t.load===20&&t.reps===8&&t.rir===2)&&r.mayAutoApply===false;}],
            ['maximum','Fixed-weight progression ceiling',()=>{const r=reviewProgression({...base,history:[receipt]});return r.status==='progression_review'&&r.referenceId===receipt.receiptId&&r.targets.length===2&&r.targets.every(t=>t.load===20&&t.reps===12)&&r.evidence?.length===2&&r.evidence.every(e=>e.reason==='EQUIPMENT_MAXIMUM_REACHED');}],
            ['scope','Different equipment history excluded',()=>{const r=reviewProgression({...base,history:[{...receipt,identity:{...identity,gymId:'different-synthetic-gym'}}]});return r.status==='progression_unresolved'&&r.reason==='CALIBRATION_REQUIRED';}],
            ['calendar','Calendar date arithmetic',()=>addCalendarDays('2028-02-28',1)==='2028-02-29'&&addCalendarDays('2028-02-29',1)==='2028-03-01']
        ];
        setResult(checks.map(([id,title,check])=>{let pass=false;try{pass=check()===true;}catch{}return {id,title,pass};}));
    };
    // Exercise the actual event reducer and replay, not a mock calculator.
    // The synthetic issuance is never submitted to a controller or saved.
    const runExtended=()=>{
        const identity={exerciseId:'db_curl',slotId:'synthetic-slot',gymId:'synthetic-gym',equipmentInstanceId:'synthetic-stock',attachmentId:'none'};
        const context={phase:'hypertrophy_accumulation',method:'dynamic',sets:2,reps:[8,12],rir:2};
        const request={workoutId:'synthetic-workout',planRevision:'synthetic-v1',issuedAt:1000,exercises:[{
            identity,unit:'lb',role:'hypertrophy_isolation',progressionContext:context,
            targets:[1,2].map(()=>({kind:'working',owner:'prescription',load:20,unit:'lb',reps:8,rir:2,restSeconds:60}))
        }]};
        const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
        const initial=issueWorkout(request);
        const start=initial.state;
        const complete=(state,i,reps,at)=>reduceWorkout(state,{id:'synthetic-complete-'+i,type:'complete',workoutId:request.workoutId,
            expectedRevision:state.revision,at,rowId:state.rows[i].id,actual:{load:20,unit:'lb',reps,rir:2}});
        const first=start?complete(start,0,12,2000):null;
        const second=first?.status==='session_ready'?complete(first.state,1,12,63000):null;
        const finished=second?.status==='session_ready'?reduceWorkout(second.state,{id:'synthetic-finish',type:'finish',workoutId:request.workoutId,
            expectedRevision:second.state.revision,at:64000}):null;
        const receipts=finished?.status==='session_ready'?workoutReceipts(finished.state):null;
        const receipt=receipts?.receipts?.[0];
        const replay=finished?.state?restoreWorkout(finished.state):null;
        const checks=[
            ['plates','Exact barbell plate layout',()=>{const r=reviewPlateLoading({kind:'barbell',unit:'lb',barWeight:45,platePairs:[{weight:45,pairs:1},{weight:10,pairs:1},{weight:5,pairs:1}]},155);return r.status==='plate_loading_review'&&r.exact===true&&r.atOrBelow.total===155&&eq(r.atOrBelow.perSide,[{weight:45,count:1},{weight:10,count:1}])&&r.mayAutoApply===false;}],
            ['actual-separation','Issued targets and actual sets stay separate',()=>first?.status==='session_ready'&&start.rows.every(r=>r.status==='pending'&&r.actual===null)&&first.state.rows[0].issuedTarget.reps===8&&first.state.rows[0].actual.reps===12&&eq(first.state.issuance.exercises,start.issuance.exercises)],
            ['pending-finish','Incomplete workout cannot finish',()=>reduceWorkout(start,{id:'synthetic-early-finish',type:'finish',workoutId:request.workoutId,expectedRevision:0,at:2000}).reason==='PENDING_ROWS_REQUIRE_RESOLUTION'],
            ['receipts-replay','Finished receipt and cold replay agree',()=>finished?.status==='session_ready'&&receipts?.status==='receipts_ready'&&receipts.receipts.length===1&&receipt.verified===true&&receipt.sets.length===2&&receipt.sets.every(s=>s.status==='performed'&&s.load===20&&s.reps===12&&s.rir===2)&&replay?.status==='session_ready'&&eq(replay.state,finished.state)&&eq(workoutReceipts(replay.state),receipts)],
            ['revision-refusal','Altered event revision is refused during replay',()=>{const changed=structuredClone(finished.state);changed.events[0].expectedRevision++;return restoreWorkout(changed).reason==='RESTORED_EVENT_REPLAY_FAILED';}],
            ['earned-increment','Verified completed work earns only available increment',()=>{const r=reviewProgression({identity,prescription:context,progressionContext:context,loadingMode:'external_load',asOf:65000,inventory:{kind:'exact',unit:'lb',loads:[20,21]},history:[receipt]});return r.status==='progression_review'&&r.referenceId===receipt.receiptId&&r.targets.length===2&&r.targets.every(t=>t.load===21&&t.reps===8&&t.rir===2)&&r.mayAutoApply===false;}]
        ];
        setExtended(checks.map(([id,title,check])=>{let pass=false;try{pass=check()===true;}catch{}return {id,title,pass};}));
    };
    return h('div',{'data-rewrite-methodology':true},
        h('h3',null,'How training decisions are made'),
        h('p',null,'Programs are built and audited against your selected equipment, training days, time limit and muscle priorities. Saved prescriptions are separate from the actual work you record.'),
        h('ul',null,
            h('li',null,'Progression uses verified completed sets on the same physical equipment. A different gym, unverified history or unavailable weight may require a new review.'),
            h('li',null,'Rep targets, effort (reps in reserve) and available weight determine progression. A fixed-weight machine or dumbbell does not gain invented weight options.'),
            h('li',null,'Recovery guidance reflects recorded exposure, not a measured physiological recovery score. Proposed changes require the applicable review and approval.')),
        h('h3',null,'Local engine self-check'),
        h('p',{className:'wpb-rewrite-support'},'Run six small checks using synthetic inputs. No personal workouts are read or changed, no data is sent, and this is not a full release or device certification.'),
        action('Run local self-check',run,busy,'tonal',{'data-engine-self-check':true}),
        result&&h('div',{'data-engine-self-check-result':true,role:'status'},
            h('strong',null,result.filter(x=>x.pass).length+' of '+result.length+' checks passed'),
            h('ul',null,result.map(x=>h('li',{key:x.id,'data-engine-self-check-id':x.id,'data-engine-self-check-pass':String(x.pass)},x.title+' — '+(x.pass?'Passed':'Failed')))),
            action('Clear self-check results',()=>setResult(null),busy,'text',{'data-engine-self-check-clear':true})),
        h('h3',null,'Extended workout self-check'),
        h('p',{className:'wpb-rewrite-support'},'Six additional synthetic checks exercise plate loading, actual set logging, incomplete-workout refusal, receipt replay, revision rejection and the next registered weight. No personal workout is started or saved.'),
        action('Run extended self-check',runExtended,busy,'tonal',{'data-engine-extended-check':true}),
        extended&&h('div',{'data-engine-extended-result':true,role:'status'},
            h('strong',null,extended.filter(x=>x.pass).length+' of '+extended.length+' checks passed'),
            h('ul',null,extended.map(x=>h('li',{key:x.id,'data-engine-extended-check-id':x.id,'data-engine-extended-pass':String(x.pass)},x.title+' — '+(x.pass?'Passed':'Failed')))),
            action('Clear extended results',()=>setExtended(null),busy,'text',{'data-engine-extended-clear':true})));
}
// Read-only original release history and explicit external support links.
// Historical notes are not a claim that every legacy feature is available here.
function ReleaseInformation({busy}){
    const [expanded,setExpanded]=useState(false);
    const [selected,setSelected]=useState(0);
    const notes=CHANGELOG[selected]?.items??[];
    const normalize=item=>typeof item==='string'?[item,'']:Array.isArray(item)?
        [String(item[1]??''),String(item[2]??'')]:
        [String(item?.title??item?.text??item?.sub??''),item?.title?String(item.text??item.sub??''):''];
    const subject=encodeURIComponent('Pursuit Iron rewrite feedback');
    const body=encodeURIComponent('What happened:\n\nWhat I expected:\n\nHow to reproduce it:\n\nNo training data is attached automatically.');
    return h('div',{'data-rewrite-release-information':true},
        h('h3',null,'Help and feedback'),
        h('p',null,'Report a problem by email. Review any details or attachments before sending; no workout data is added automatically.'),
        h(UiAction,{as:'a',variant:'tonal',href:'mailto:pursuitiron@gmail.com?subject='+subject+'&body='+body,'data-rewrite-support-email':true},'Email a bug report'),
        h(UiAction,{as:'a',variant:'tonal',href:'https://ko-fi.com/extracteddeath',target:'_blank',rel:'noopener noreferrer','data-rewrite-support-link':true},'Support development (optional)'),
        h(UiAction,{as:'a',variant:'tonal',href:'./privacy.html',target:'_blank',rel:'noopener noreferrer','data-rewrite-privacy-link':true},'Privacy policy'),
        h('h3',null,'What’s new in the development rewrite'),
        h('p',{className:'wpb-rewrite-support'},'Development preview, not a production release announcement. The original build history remains below.'),
        h('ul',{'data-rewrite-current-highlights':true},
            h('li',null,'Train without a selected program using Freestyle, with reusable routines, reviewed progression and exact actual-work history.'),
            h('li',null,'Create and review new gallery starters through the rewritten constructor. Review physical equipment before issuing workouts.'),
            h('li',null,'Inspect recorded performance, actual-versus-issued sets and verified equipment-specific load decisions.'),
            h('li',null,'Open eleven local movement illustrations with static positions, optional animation and reduced-motion support.')),
        h('h3',null,'Release highlights'),
        h('p',{className:'wpb-rewrite-support'},'Major changes from the original app, grouped by what matters when you train. These historical highlights do not certify availability in this development rewrite.'),
        h('ul',{'data-rewrite-changelog-highlights':true},CHANGELOG_HIGHLIGHTS.map(item=>h('li',{key:item.title,'data-release-highlight':true},
            h('strong',null,item.title),h('p',null,item.text)))),
        action(expanded?'Hide full build history':'Full build history',()=>{setExpanded(!expanded);setSelected(0);},busy,'text',{'data-rewrite-changelog-toggle':true,'aria-expanded':expanded}),
        expanded&&h('div',{'data-rewrite-changelog':true},
            h('p',{className:'wpb-rewrite-support'},'Detailed historical archive · '+CHANGELOG.length+' releases. Includes older fixes and technical changes for troubleshooting.'),
            h('label',null,'Release',h('select',{value:String(selected),onChange:e=>setSelected(Number(e.target.value)),disabled:busy,'data-rewrite-changelog-release':true,style:{width:'100%',minHeight:'48px'}},
                CHANGELOG.map((r,i)=>h('option',{key:r.build+':'+i,value:String(i)},'v'+r.version+' · build '+r.build)))),
            h('h4',{'data-rewrite-changelog-heading':true},'v'+CHANGELOG[selected].version+' · build '+CHANGELOG[selected].build),
            h('ul',{'data-rewrite-changelog-items':true},notes.map((item,i)=>{
                const [title,detail]=normalize(item);
                return h('li',{key:i},h('strong',null,title),detail&&h('p',null,detail));
            }))));
}
const backupSummaryLabels={revision:'Workspace revision',plans:'Saved plans',weeks:'Program weeks',finishedWorkouts:'Verified completed workouts',
    receipts:'Progression receipts',notes:'Saved notes',exerciseFeedbackRecords:'Exercise feedback records',injuryReports:'Injury reports',activeInjuries:'Active injuries',legacyInjuryImports:'Original injury imports',
    legacyGymImported:'Original gyms imported',stagedLegacySources:'Original programs and cycles reviewed',savedFreestyleRoutines:'Saved freestyle routines',
    otherStoredHistoryRecords:'Other stored history records (not verified workouts)',originalArchivePresent:'Original archive included',
    originalHistoryRecords:'Original history records (reference only)',originalHistorySavedSource:'Original history with saved source',
    originalHistoryDeletedOrUnknownSource:'Original history with deleted or unknown source',originalHistoryAmbiguousSource:'Original history with ambiguous source',
    originalArchivedDrafts:'Archived original drafts',originalArchivedCycles:'Archived original cycles',bodyMeasurements:'Body measurements',
    bodyWeightMeasurements:'Body weight measurements',profileConfigured:'Training profile configured',injuryAdjustments:'Injury adjustments',gyms:'Saved gyms',activeWorkout:'Active workout'};
function BackupSummary({summary}){
    return h('dl',null,Object.entries(summary).map(([key,value])=>h('div',{key,'data-backup-summary-field':key},
        h('dt',null,backupSummaryLabels[key]??label(key)),h('dd',null,typeof value==='boolean'?(value?'Yes':'No'):String(value)))));
}
// Each previously unrecorded prescription choice must be supplied explicitly.
// This draft is not a compiled plan and cannot assign an unsupported ID.
function LegacyShareMapping({source,busy,onReview}){
    const slots=source.days.flatMap(d=>d.slots);
    const [phase,setPhase]=useState(''),[values,setValues]=useState({});
    const choices={exerciseId:[],role:['primary_strength','secondary_strength','hypertrophy_compound','hypertrophy_isolation'],
        method:['double','dynamic','linear','ladder','e1rm'],loadingMode:['external_load','bodyweight']};
    const required=s=>['exerciseId','role','method','loadingMode','activeSeconds','setupSeconds',...(s.rir===null?['rir']:[]),...(s.restSeconds===null?['restSeconds']:[]),...(s.linkedToNext?['transitionSeconds']:[])];
    const limits={activeSeconds:[1,600],setupSeconds:[0,3600],rir:[0,10],restSeconds:[0,900],transitionSeconds:[5,120]};
    const slotKey=s=>s.dayIndex+':'+s.slotIndex;
    const valid=s=>required(s).every(k=>{
        const x=values[slotKey(s)]?.[k];
        if(x===undefined||x==='')return false;
        if(k==='exerciseId')return s.canonicalCandidates.includes(x);
        if(choices[k])return choices[k].includes(x);
        const n=Number(x),[lo,hi]=limits[k];return Number.isSafeInteger(n)&&n>=lo&&n<=hi;
    });
    const complete=!!phase&&slots.length>0&&slots.every(valid);
    const fieldName={exerciseId:'Current exercise',role:'Prescription role',method:'Progression method',loadingMode:'Loading mode',activeSeconds:'Active seconds per set',setupSeconds:'Setup seconds',rir:'Missing RIR',restSeconds:'Missing rest seconds',transitionSeconds:'Pair transition seconds'};
    return h('div',{'data-legacy-mapping':true},
        h('h4',null,'Explicit prescription mapping'),
        h('p',null,'Choose all missing fields. The original sets, reps, recorded RIR, rest and pair links cannot be edited in this mapping. No unsupported exercise may be skipped.'),
        h('label',null,'Training phase',h(UiField,{as:'select',value:phase,disabled:busy,'data-legacy-mapping-phase':true,onChange:e=>setPhase(e.target.value)},
            h('option',{value:''},'Choose phase'),['foundation','hypertrophy_accumulation','mixed_accumulation','strength_accumulation','intensification','maintenance'].map(x=>h('option',{key:x,value:x},label(x))))),
        slots.map(s=>h('details',{key:slotKey(s),'data-legacy-mapping-slot':slotKey(s)},
            h('summary',null,s.legacyExerciseId+' · '+(valid(s)?'Fields complete':'Needs review')),
            !s.canonicalCandidates.length?h('p',{role:'status'},'No supported mapping. This original program cannot be imported without every slot resolved.'):
                required(s).map(k=>{
                    const value=values[slotKey(s)]?.[k]??'',opts=k==='exerciseId'?s.canonicalCandidates:choices[k];
                    const update=e=>{const value=e.target.value;setValues(old=>({...old,[slotKey(s)]:{...old[slotKey(s)],[k]:value}}));};
                    return h('label',{key:k},fieldName[k],opts?h(UiField,{as:'select',value,disabled:busy,'data-legacy-map-field':k,onChange:update},
                        h('option',{value:''},'Choose explicitly'),opts.map(x=>h('option',{key:x,value:x},label(x)))):
                        h(UiField,{type:'number',value,min:limits[k][0],max:limits[k][1],step:1,disabled:busy,'data-legacy-map-field':k,onChange:update}));
                }))),
        h('p',{role:'status','data-legacy-mapping-complete':String(complete)},slots.filter(valid).length+' of '+slots.length+' slots mapped'),
        action('Review mapped original program',()=>onReview({sourceFingerprint:source.sourceFingerprint,phase,resolutions:slots.map(s=>({
            dayIndex:s.dayIndex,slotIndex:s.slotIndex,...Object.fromEntries(required(s).map(k=>[k,choices[k]?values[slotKey(s)][k]:Number(values[slotKey(s)][k])]))
        }))}),busy||!complete,'tonal'));
}
function SavedWeekText({text,busy}){
    const [status,setStatus]=useState('');
    const pending=useRef(false);
    const copy=async()=>{
        if(pending.current)return;
        pending.current=true;
        setStatus('Copying…');
        try{
            await navigator.clipboard.writeText(text);
            setStatus('Week copied.');
        }catch{
            setStatus('Clipboard unavailable. Select the week text to copy it manually.');
        }finally{pending.current=false;}
    };
    return h('div',{'data-saved-week-text':true},
        h('label',null,'Week as plain text',h(UiField,{as:'textarea',readOnly:true,value:text,rows:5})),
        action('Copy plain text',copy,busy||status==='Copying…','tonal'),
        status&&h('p',{role:'status'},status));
}
function ProgramSharePanel({session,screen,busy,run,onImported}){
    const plan=screen.view?.plan,revision=screen.workspaceRevision,locked=busy||screen.selectionLocked;
    const [kind,setKind]=useState('week'),[weekId,setWeekId]=useState(plan?.weeks[0]?.id??'');
    const [title,setTitle]=useState(plan?.preferences?.name??plan?.name??'Shared training plan');
    const [specialized,setSpecialized]=useState(false),[exported,setExported]=useState(null);
    const [code,setCode]=useState(''),[repeatWeeks,setRepeatWeeks]=useState(1),[equipment,setEquipment]=useState([]);
    const [allowBodyweight,setAllowBodyweight]=useState(false),[allowSupersets,setAllowSupersets]=useState(false);
    const [includeWarmups,setIncludeWarmups]=useState(true),[minutes,setMinutes]=useState(60),[review,setReview]=useState(null);
    const exact=review?.proposal.workspaceRevision===revision,cycle=/^PI[45]-/.test(code.trim());
    const currentExport=exported?.revision===revision?exported:null;
    const [legacyInspection,setLegacyInspection]=useState(null),[legacyMappingOpen,setLegacyMappingOpen]=useState(false);
    const exactLegacy=legacyInspection?.revision===revision&&legacyInspection.code===code?legacyInspection.result:null;
    const inspectLegacy=()=>{setLegacyInspection(null);setLegacyMappingOpen(false);setReview(null);run(()=>session.inspectLegacyProgramShare({workspaceRevision:revision,code}),result=>setLegacyInspection({revision,code,result}));};
    const [shareFile,setShareFile]=useState(null),[fileReading,setFileReading]=useState(false),[shareFileError,setShareFileError]=useState('');
    const fileGeneration=useRef(0);
    useEffect(()=>{fileGeneration.current++;setShareFile(null);setShareFileError('');setFileReading(false);return ()=>{fileGeneration.current++;};},[revision,screen.selectionLocked]);
    const stagedFile=shareFile?.revision===revision?shareFile:null;
    const readShareFile=async event=>{
        const file=event.target.files?.[0];event.target.value='';
        const request=++fileGeneration.current;
        setShareFile(null);setShareFileError('');
        if(!file||locked||fileReading||code.trim()||review)return;
        // Covers the largest supported PI4/PI5 base64 envelope; the controller
        // still owns format, checksum, eligibility and prescription validation.
        if(file.size<1||file.size>Math.ceil(1000000*4/3)+100){setShareFileError('Share file is empty or too large.');return;}
        setFileReading(true);
        try{
            const text=await file.text();
            if(request!==fileGeneration.current)return;
            const candidate=text.trim();
            if(!/^PI[2345]-[^\s]+$/i.test(candidate)){setShareFileError('This file does not contain a single supported program share code.');return;}
            setShareFile({revision,code:candidate});
        }catch{if(request===fileGeneration.current)setShareFileError('Could not read the program share file.');}
        finally{if(request===fileGeneration.current)setFileReading(false);}
    };
    // Equipment, repeat count and duration are separate inputs to the next
    // reviewed proposal. Keep explicit source mapping for the same code, but
    // never keep its approval after an option changes.
    const change=(setter,value)=>{setter(value);setReview(null);if(setter===setCode){setLegacyInspection(null);setLegacyMappingOpen(false);}};
    const toggle=(title,value,setter)=>h('label',null,h(UiField,{type:'checkbox',checked:value,disabled:locked,onChange:e=>change(setter,e.target.checked)}),title);
    return h('div',{'data-program-sharing':true},
        section('Share a program',h('div',null,
            h('p',null,'Share prescriptions only. Personal history, calibration loads, notes and private measurements are not included.'),
            plan?h('div',null,
                h('label',null,'Share title',h(UiField,{value:title,maxLength:100,disabled:locked,'data-share-title':true,onChange:e=>{setTitle(e.target.value);setExported(null);}})),
                h('label',null,'Share type',h(UiField,{as:'select',value:kind,disabled:locked,onChange:e=>{setKind(e.target.value);setExported(null);}},
                    h('option',{value:'week'},'One training week'),h('option',{value:'cycle'},'Entire fixed cycle'))),
                kind==='week'&&h('label',null,'Training week',h(UiField,{as:'select',value:weekId,disabled:locked,onChange:e=>{setWeekId(e.target.value);setExported(null);}},
                    plan.weeks.map(w=>h('option',{key:w.id,value:w.id},'Week '+w.absoluteWeek+' · '+label(w.phase))))),
                kind==='cycle'&&h('label',null,h(UiField,{type:'checkbox',checked:specialized,disabled:locked,onChange:e=>{setSpecialized(e.target.checked);setExported(null);}}),'Include supported specialized prescriptions'),
                action('Prepare program share',()=>run(()=>session.exportProgramShare({workspaceRevision:revision,kind,weekId,title,includeSpecialized:specialized}),result=>{
                    if(['program_share_ready','program_cycle_share_ready'].includes(result.status))setExported({...result,revision});
                }),locked||!title.trim()),
                currentExport&&!locked&&h('div',{'data-share-code':true},
                    currentExport.status==='program_share_ready'&&typeof currentExport.text==='string'&&h(SavedWeekText,{key:currentExport.code,text:currentExport.text,busy}),
                    h('label',null,'Share code',h(UiField,{as:'textarea',value:currentExport.code,readOnly:true,rows:5})),
                    action('Copy share code',async()=>{try{await navigator.clipboard.writeText(currentExport.code);}catch{/* Select and copy the visible code manually. */}},busy),
                    h(BackupDownload,{bytes:currentExport.code,name:'pursuit-iron-program.txt',caption:'Download program code',mediaType:'text/plain',actionVariant:'tonal'}),
                    action('Use code in empty import draft',()=>change(setCode,currentExport.code),locked||fileReading||!!code.trim()||!!review,'text'),
                    action('Discard prepared share',()=>setExported(null),busy,'text'),
                    h('p',null,'The text file contains only the prepared prescription share code. You can copy it into an import draft, but import still requires a separate equipment and prescription review.'))):
                h('p',null,'Select a training plan to export.'))),
        section('Import a shared program',h('div',null,
            h('p',null,'Import creates a separate plan with flexible scheduling. Review equipment and duration. Loads require independent calibration.'),
            h('p',{className:'wpb-rewrite-support'},'Changing import options keeps explicit mappings for the same verified source, but requires a new review. Changing the source code clears its mapping.'),
            h('label',null,'Share code',h(UiField,{as:'textarea',value:code,disabled:locked,rows:5,'data-share-import-code':true,onChange:e=>change(setCode,e.target.value)})),
            h('label',null,'Open program share text file',h(UiField,{type:'file',accept:'.txt,text/plain',disabled:locked||fileReading||!!code.trim()||!!review,'data-share-file-input':true,onChange:readShareFile})),
            h('p',{className:'wpb-rewrite-support'},'Choose a text file only when the import draft is empty. File loading does not validate or import a program.'),
            fileReading&&h('p',{role:'status'},'Reading local share file…'),
            shareFileError&&h('p',{role:'status','data-share-file-error':true},shareFileError),
            stagedFile&&h('div',{'data-share-file-staged':true},
                h('p',null,'Share code ready to copy into the import draft. A separate review is required.'),
                action('Use file in empty import draft',()=>{change(setCode,stagedFile.code);setShareFile(null);},locked||fileReading||!!code.trim()||!!review,'tonal'),
                action('Discard selected file',()=>setShareFile(null),locked||fileReading,'text')),
            /^PI2-/i.test(code.trim())&&h('div',{'data-legacy-share-inspection':true},
                h('p',null,'Legacy PI2 shares require a separate mapping review. Inspect the original payload first; this does not create a program.'),
                action('Inspect original PI2 code',inspectLegacy,locked||fileReading,'tonal'),
                exactLegacy&&h('div',{'data-legacy-share-status':exactLegacy.status},
                    exactLegacy.status!=='legacy_share_decoded'?h('p',{role:'status'},'Original code could not be verified: '+label(exactLegacy.reason??'Unresolved')):
                    h('div',null,
                        h('h4',null,exactLegacy.title),
                        h('p',{'data-legacy-share-weeks':exactLegacy.sourceWeeks},exactLegacy.sourceWeeks+' source weeks · One shared prescription week'),
                        h('p',{'data-legacy-share-fingerprint':exactLegacy.sourceFingerprint},'Source fingerprint: '+exactLegacy.sourceFingerprint),
                        h('p',null,'Original settings: '+exactLegacy.sourceConfig.join(' / ')),
                        h('p',{className:'wpb-rewrite-support'},'The sender’s custom exercises may have been omitted. Missing prescriptions and all mapping choices require explicit review. Candidate IDs below are reference suggestions, not assigned replacements.'),
                        exactLegacy.days.map((day,di)=>h('details',{key:di,'data-legacy-share-day':di},
                            h('summary',null,day.label+' · '+day.slots.length+' original exercises'),
                            day.slots.map(slot=>h('div',{key:slot.slotIndex,'data-legacy-share-slot':slot.dayIndex+':'+slot.slotIndex,'data-legacy-exercise':slot.legacyExerciseId},
                                h('h4',null,slot.legacyExerciseId),
                                h('p',{'data-legacy-slot-sets':slot.sets,'data-legacy-slot-reps':slot.reps.join('-')},slot.sets+' sets · '+slot.reps.join('–')+' reps'),
                                h('p',{'data-legacy-slot-rir':slot.rir??'missing','data-legacy-slot-rest':slot.restSeconds??'missing'},'RIR: '+(slot.rir??'Not recorded')+' · Rest: '+(slot.restSeconds===null?'Not recorded':slot.restSeconds+'s')),
                                h('p',null,slot.primary?'Original primary exercise':'Original accessory',slot.linkedToNext?' · Linked to next exercise':''),
                                h('p',{'data-legacy-slot-candidates':JSON.stringify(slot.canonicalCandidates)},slot.canonicalCandidates.length?'Exact catalog candidates: '+slot.canonicalCandidates.join(', '):'No verified catalog candidate. Mapping unresolved.')))))),
                    exactLegacy.status==='legacy_share_decoded'&&action('Map original prescriptions',()=>setLegacyMappingOpen(true),locked||legacyMappingOpen,'tonal'),
                    exactLegacy.status==='legacy_share_decoded'&&legacyMappingOpen&&h(LegacyShareMapping,{key:exactLegacy.sourceFingerprint,source:exactLegacy,
                        busy:locked||!!review||!Number.isSafeInteger(minutes)||minutes<5||minutes>240||!Number.isSafeInteger(repeatWeeks)||repeatWeeks<1||repeatWeeks>16,
                        onReview:legacyMapping=>run(()=>session.reviewProgramShare({workspaceRevision:revision,code,repeatWeeks,equipment,allowBodyweight,allowSupersets,includeWarmups,maximumSessionSeconds:minutes*60,legacyMapping}),result=>setReview(result.status==='operation_review'?result:null))}),
                    action('Close original inspection',()=>{setLegacyInspection(null);setLegacyMappingOpen(false);setReview(null);},locked,'text'))),
            !cycle&&h('label',null,'Repeat shared week',h(UiField,{type:'number',min:1,max:16,value:repeatWeeks,disabled:locked,'data-share-repeat-weeks':true,onChange:e=>change(setRepeatWeeks,Number(e.target.value))})),
            h('h4',null,'Available equipment'),
            BUILDER_EQUIPMENT.map(e=>h('label',{key:e},h(UiField,{type:'checkbox',checked:equipment.includes(e),disabled:locked,'data-share-equipment':e,
                onChange:event=>change(setEquipment,event.target.checked?[...equipment,e]:equipment.filter(x=>x!==e))}),label(e))),
            toggle('Allow bodyweight exercises',allowBodyweight,setAllowBodyweight),toggle('Allow supersets',allowSupersets,setAllowSupersets),
            toggle('Include warmups',includeWarmups,setIncludeWarmups),
            h('label',null,'Maximum session minutes',h(UiField,{type:'number',min:5,max:240,value:minutes,disabled:locked,onChange:e=>change(setMinutes,Number(e.target.value))})),
            action('Review shared program',()=>run(()=>session.reviewProgramShare({workspaceRevision:revision,code,repeatWeeks,equipment,
                allowBodyweight,allowSupersets,includeWarmups,maximumSessionSeconds:minutes*60}),result=>{
                setReview(result.status==='operation_review'?result:null);
            }),locked||fileReading||!/^PI[345]-/.test(code.trim())||!Number.isSafeInteger(minutes)||minutes<5||minutes>240||!cycle&&(!Number.isSafeInteger(repeatWeeks)||repeatWeeks<1||repeatWeeks>16)),
            exact&&h('div',{'data-share-import-review':true},
                h('h4',null,review.proposal.plan.name??'Shared program'),
                h('p',null,review.proposal.plan.weeks.length+' weeks · independent load calibration required'),
                review.proposal.plan.sharedImport&&h('div',{'data-share-review-source':review.proposal.plan.sharedImport.sourceFingerprint},
                    h('p',null,'Verified source fingerprint: '+review.proposal.plan.sharedImport.sourceFingerprint),
                    review.proposal.plan.sharedImport.legacySource&&h('p',null,'Original PI2 · '+review.proposal.plan.sharedImport.legacySource.sourceWeeks+' source weeks · explicitly completed prescriptions'),
                    h('p',{className:'wpb-rewrite-support'},'The new plan has no imported training history or calibration loads. Existing programs and actual records remain unchanged.')),
                review.proposal.plan.weeks.map(w=>h('details',{key:w.id},
                    h('summary',null,'Week '+w.absoluteWeek+' · '+label(w.phase)),w.sessions.map(s=>h('div',{key:s.dayId},
                        h('h4',null,s.label??label(s.dayId)),sessionOutline(s),
                        h('ul',null,s.exercises.map(e=>h('li',{key:e.slotId,'data-share-review-slot':e.slotId},
                            h('strong',null,planExerciseName(review.proposal.plan,e.exerciseId)),
                            h('p',{'data-share-review-prescription':JSON.stringify({sets:e.sets,reps:e.prescription.reps,rir:e.prescription.rir,restSeconds:e.prescription.restSeconds,method:e.prescription.progressionMethod,loadingMode:e.prescription.loadingMode,activeSeconds:e.activeSeconds,setupSeconds:e.setupSeconds})},
                                e.sets+' sets · '+e.prescription.reps.join('–')+' reps · '+e.prescription.rir+' RIR · '+e.prescription.restSeconds+'s rest'),
                            h('p',{className:'wpb-rewrite-support'},label(e.prescription.role)+' · '+label(e.prescription.progressionMethod)+' · '+label(e.prescription.loadingMode)+' · '+e.activeSeconds+'s active / '+e.setupSeconds+'s setup'),
                            h('p',{className:'wpb-rewrite-support'},'Load requires independent calibration or verified history.')))),
                        (s.executionGroups??[]).map((g,i)=>h('p',{key:g.id??i,'data-share-review-group':true},label(g.kind)+' · '+(g.schedule?.transitionSeconds!==undefined?g.schedule.transitionSeconds+'s transition · ':'')+'reviewed execution group')))))),
                action('Import reviewed program',()=>run(()=>session.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint}),result=>{
                    if(['transaction_committed','transaction_already_applied'].includes(result.status)){setReview(null);setCode('');onImported(result);}
                    else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setReview(null);
                }),locked,'primary'),
                action('Cancel share review',()=>setReview(null),busy)))));
}
function MigrationInventoryPanel({session,screen,busy,run}){
    const [review,setReview]=useState(null);
    const current=review?.workspaceRevision===screen.workspaceRevision?review:null;
    const disposition=id=>({suffix_reviewed:'Migrated into a reviewed training plan',completed_cycle_archived:'Completed cycle retained in archive',inactive_cycle_archived:'Inactive cycle retained in archive',inactive_program_archived:'Inactive program retained in archive'})[id]??label(id);
    return section('Original migration inventory',h('div',{'data-migration-inventory':true},
        h('p',{className:'wpb-rewrite-support'},'See what happened to original programs, cycles and unsaved drafts. This is the original migration receipt, not a new migration or engine switch.'),
        action('Review original migration inventory',()=>run(()=>session.readMigrationInventory({workspaceRevision:screen.workspaceRevision}),setReview),busy,'tonal'),
        current?.status==='migration_inventory_absent'&&h('p',{role:'status'},'No original migration receipt is available for this workspace.'),
        current?.status==='migration_inventory_ready'&&h('div',{'data-migration-inventory-ready':true,'data-migration-source-fingerprint':current.sourceFingerprint},
            h('p',null,'Original materialization revision '+current.materializedAtRevision),
            h('p',null,current.sources.length+' original sources · '+current.archivedDraftIds.length+' explicitly archived drafts · '+current.history.total+' original history records'),
            h('p',{className:'wpb-rewrite-support'},'Original history is reference-only and does not authorize progression loads or lifetime records. Later plan changes do not change this receipt.'),
            current.sources.map(row=>h('details',{key:row.kind+':'+row.sourceId,'data-migration-source-id':row.sourceId,'data-migration-source-kind':row.kind,'data-migration-disposition':row.disposition},
                h('summary',null,(row.currentPlanName??row.sourceId)+' · '+disposition(row.disposition)),
                h('p',null,'Original '+row.kind+' ID: '+row.sourceId+(row.originallySelected?' · originally selected':'')),
                h('p',null,'Original program IDs: '+row.programIds.join(', ')),
                h('p',null,row.historyRows+' original history records'),
                row.planId&&h('p',{'data-migration-mapped-plan':row.planId},row.currentPlanExists?'Current saved plan: '+row.currentPlanName:'Mapped plan is no longer in the current library. The original archive remains preserved.'),
                row.issues.length>0&&h('p',null,'Original review issues: '+row.issues.map(label).join(' · ')))),
            current.archivedDraftIds.length>0&&h('div',null,h('h4',null,'Explicitly preserved drafts'),
                h('p',null,'These drafts remain in the original archive and are not executable training plans.'),
                h('ul',null,current.archivedDraftIds.map(id=>h('li',{key:id,'data-migration-draft-id':id},id)))),
            h('details',null,h(UiSummary,{variant:'disclosure'},'Source fingerprint and coverage'),
                h('p',{style:{overflowWrap:'anywhere'}},current.sourceFingerprint),h(BackupSummary,{summary:current.history})),
            action('Close migration inventory',()=>setReview(null),busy,'text')),
        review&&!current&&h('p',{role:'status'},'Workspace changed. Review the original migration inventory again.')));
}
function WorkspaceBackupPanel({session,screen,busy,run,onRestored}){
    const [password,setPassword]=useState(''),[exported,setExported]=useState(null),
        [backup,setBackup]=useState(''),[restorePassword,setRestorePassword]=useState(''),
        [review,setReview]=useState(null),[safety,setSafety]=useState(null),[safetyPassword,setSafetyPassword]=useState(''),
        [offered,setOffered]=useState(false),[saved,setSaved]=useState(false),[fileError,setFileError]=useState('');
    const [original,setOriginal]=useState(null),[backupOffered,setBackupOffered]=useState(false),[backupSaved,setBackupSaved]=useState(false);
    const revision=screen.workspaceRevision,locked=busy||screen.selectionLocked;
    const originalExact=original?.summary?.revision===revision,backupExact=exported?.summary?.revision===revision;
    const resetReview=()=>{setReview(null);setSafety(null);setOffered(false);setSaved(false);};
    const exact=review?.proposal.currentRevision===revision;
    const selectedFileRead=useRef(0),verificationGeneration=useRef(0);
    const [verification,setVerification]=useState(null),[verifying,setVerifying]=useState(false);
    const clearVerification=()=>{verificationGeneration.current++;setVerification(null);setVerifying(false);};
    useEffect(()=>()=>{selectedFileRead.current++;verificationGeneration.current++;session.invalidateRestoreReview();},[session]);
    const verifySelected=async()=>{
        if(locked||verifying||!backup||!validPassword(restorePassword))return;
        const request=++verificationGeneration.current;
        setVerification(null);setVerifying(true);
        try{
            const result=await verifyEncryptedWorkspaceBackup(backup,restorePassword);
            if(request===verificationGeneration.current)setVerification(result);
        }catch{
            if(request===verificationGeneration.current)setVerification({status:'backup_unresolved'});
        }finally{if(request===verificationGeneration.current)setVerifying(false);}
    };
    const safetyExact=safety?.summary.revision===revision;
    const preparedCopyMatches=verification?.status==='encrypted_backup_verified'&&backupExact&&backup===exported.backup;
    const validPassword=s=>s.length>=12&&s.length<=1024;
    const pass=(title,value,set,disabled=locked)=>h('label',null,title,h(UiField,{type:'password',value,disabled,autoComplete:'new-password',maxLength:1024,onChange:e=>set(e.target.value)}));
    return h('div',{'data-workspace-backup':true},
        section('Encrypted backup',h('div',null,
            h('p',null,'Backups include local training plans, actuals and personal records. Keep the encrypted file and its passphrase separately. Lost passphrases cannot be recovered.'),
            screen.selectionLocked&&h('p',null,'Finish your active workout before exporting or restoring a workspace.'),
            pass('Backup passphrase (12 or more characters)',password,setPassword),
            action('Prepare encrypted backup',()=>run(()=>session.exportBackup({workspaceRevision:revision,password}),result=>{
                if(result.status==='encrypted_backup_ready'){setExported(result);setPassword('');setBackupOffered(false);setBackupSaved(false);}
            }),locked||!validPassword(password),'primary'),
            exported&&h('div',{'data-encrypted-backup-ready':true},
                h('p',null,'Encrypted snapshot of revision '+exported.summary.revision),
                h(BackupSummary,{summary:exported.summary}),
                h(BackupDownload,{bytes:exported.backup,name:'pursuit-iron-'+exported.summary.revision+'.json',onOffered:()=>setBackupOffered(true)}),
                action('Clear prepared backup',()=>setExported(null),busy)))),
        section('Original app recovery',h('div',{'data-original-app-recovery':true},
            h('p',null,'Review the preserved original archive and any training changes since activation. This does not switch engines or modify this installation.'),
            action('Review original app recovery',()=>run(()=>session.reviewOriginalRecovery({workspaceRevision:revision}),setOriginal),busy),
            originalExact&&h(BackupSummary,{summary:original.summary}),
            originalExact&&h('div',{'data-original-recovery-result':original.reason,'data-reviewed-revision':original.summary.revision},
                h('p',{role:'status'},original.eligibleForIsolatedRestore?'No committed post-activation changes detected. The original archive is verified.':'The current workspace has changed since activation. Keep it intact; a reverse migration review is required.'),
                !original.eligibleForIsolatedRestore&&h('div',{'data-original-recovery-revisions':original.summary.revision-original.summary.activationRevision},
                    h('p',null,'Workspace revision '+original.summary.activationRevision+' at activation; revision '+original.summary.revision+' now. This includes saved changes and undo operations, not just completed workouts.'),
                    h('p',null,'An undo does not reset the activation boundary. Keep your current training data and prepare an encrypted backup above before considering recovery.'))),
            original?.status==='original_recovery_review'&&!originalExact&&h('p',{role:'status'},'Training data changed since this review. Review original app recovery again.'),
            original&&original.status!=='original_recovery_review'&&h('p',{role:'status'},label(original.reason)),
            originalExact&&original.eligibleForIsolatedRestore&&h('div',null,
                h('p',null,'First download your encrypted backup above. The original archive is unencrypted and is intended only for an independently verified isolated original-app installation, not this activated origin.'),
                h('label',null,h(UiField,{type:'checkbox',disabled:busy||!backupExact||!backupOffered,checked:backupSaved,onChange:e=>setBackupSaved(e.target.checked)}),'I saved the current encrypted backup and know its passphrase.'),
                backupExact&&backupSaved&&h(BackupDownload,{bytes:original.originalBackup,name:'pursuit-iron-original-archive-'+revision+'.json',caption:'Download verified original archive'})))),
        section('Restore encrypted backup',h('div',null,
            h('p',null,'Restore replaces this workspace rather than merging it. A verified replacement-engine backup from another device can be adopted only before this device has saved training or settings. Original migrated archives remain read-only.'),
            h('label',null,'Encrypted backup file',h(UiField,{type:'file',accept:'.json,application/json',disabled:locked,onChange:async e=>{
                const readId=++selectedFileRead.current;
                const file=e.target.files?.[0];session.invalidateRestoreReview();clearVerification();resetReview();setBackup('');setRestorePassword('');setFileError('');
                if(!file)return;
                if(file.size>45*1024*1024){setFileError('Backup exceeds supported file size.');return;}
                try{
                    const bytes=await file.text();
                    if(readId===selectedFileRead.current)setBackup(bytes);
                }catch{
                    if(readId===selectedFileRead.current)setFileError('Could not read backup file.');
                }
            }})),
            fileError&&h('p',{role:'status'},fileError),
            backup&&h('p',null,'Encrypted file loaded locally.'),
            pass('Passphrase for selected file',restorePassword,v=>{session.invalidateRestoreReview();clearVerification();setRestorePassword(v);resetReview();}),
            h('p',{className:'wpb-rewrite-support'},'Check that a saved encrypted backup opens and passes integrity checks before relying on it. Verification does not restore data or confirm that this device is eligible to replace its workspace.'),
            action(verifying?'Verifying backup…':'Verify backup without restoring',verifySelected,locked||verifying||!backup||!validPassword(restorePassword),'tonal'),
            verification&&h('div',{'data-backup-verification':verification.status,role:'status'},
                verification.status==='encrypted_backup_verified'?
                    h('div',null,h('strong',null,'Backup verified. Nothing was restored.'),
                        h(BackupSummary,{summary:verification.summary}),
                        preparedCopyMatches&&h('p',{'data-backup-copy-match':true},'This file exactly matches the encrypted snapshot prepared here for the current workspace revision.'),
                        verification.summary.originalArchivePresent&&h('p',null,'Original archived history is preserved for reference; it is not counted as verified completed workouts or used to authorize progression.'),
                        verification.unmatchedReceipts>0&&h('p',null,verification.unmatchedReceipts+' reference-only receipts without verified workout replay.'),
                        h('p',null,'Keep the file and passphrase separately. A restore still requires its own review and safety copy.')):
                    h('p',null,'Could not verify this backup. Check the file and passphrase. Nothing was restored.')),

            action('Review restore',()=>{resetReview();return run(()=>session.reviewRestore({workspaceRevision:revision,backup,password:restorePassword}),result=>{
                if(result.status==='workspace_restore_review')setReview(result);
            });},locked||verifying||!backup||!validPassword(restorePassword)),
            review&&!exact&&h('p',null,'Workspace changed. Review the restore again.'),
            exact&&h(UiReviewBody,{'data-restore-review':true},
                h('h4',null,'Current workspace'),h(BackupSummary,{summary:review.proposal.before}),
                h('h4',null,'Replacement workspace'),h(BackupSummary,{summary:review.proposal.after}),
                review.proposal.freshDeviceAdoption&&h('p',{'data-fresh-device-adoption':true},'This empty device will adopt the backup’s training data while retaining its own storage authority. The original device is unchanged.'),
                h('p',null,'Current data and undo history will be replaced. Save an encrypted safety copy before approving.'),
                review.proposal.replacementCoverage&&h('details',{open:true,'data-restore-impact':true},
                    h(UiSummary,{variant:'disclosure'},'Records affected by replacement'),
                    h('p',{className:'wpb-rewrite-support'},'Identical counts alone do not mean identical data. These comparisons count exact records, including changed versions. They are not a merge or a complete inventory of every setting.'),
                    ...review.proposal.replacementCoverage.map(row=>h('div',{key:row.key,'data-restore-impact-row':row.key},
                        h('h4',null,({plans:'Saved plans',finishedWorkouts:'Completed workouts',coachingReceipts:'Progression receipts',history:'Other stored history',trainingNotes:'Training note records',exerciseFeedbackEvents:'Exercise feedback records',freestyleRoutineEvents:'Saved routine changes',profileEvents:'Profile records',injuryEvents:'Injury records'})[row.key]??label(row.key)),
                        h('p',{'data-restore-impact-identical':row.identical},row.identical+' identical · '+row.current+' current · '+row.replacement+' in backup'),
                        row.currentNotIdentical>0&&h('p',{role:'status','data-restore-impact-current':row.currentNotIdentical},row.currentNotIdentical+' current record'+(row.currentNotIdentical===1?' is':'s are')+' absent or different in this backup.'),
                        row.replacementNotIdentical>0&&h('p',{'data-restore-impact-replacement':row.replacementNotIdentical},row.replacementNotIdentical+' backup record'+(row.replacementNotIdentical===1?' is':'s are')+' new or different.')))),
                pass('Safety-copy passphrase (12 or more characters)',safetyPassword,v=>{setSafetyPassword(v);setSafety(null);setOffered(false);setSaved(false);}),
                action('Prepare current safety copy',()=>run(()=>session.exportBackup({workspaceRevision:revision,password:safetyPassword}),result=>{
                    if(result.status==='encrypted_backup_ready'){setSafety(result);setOffered(false);setSaved(false);}
                }),locked||!validPassword(safetyPassword)),
                safetyExact&&h('div',null,
                    h(BackupDownload,{bytes:safety.backup,name:'pursuit-iron-safety-'+revision+'.json',onOffered:()=>setOffered(true)}),
                    h('label',null,h(UiField,{type:'checkbox',disabled:locked||!offered,checked:saved,onChange:e=>setSaved(e.target.checked)}),'I saved the safety copy and know its passphrase.')),
                action('Replace workspace with reviewed backup',()=>run(()=>session.acceptRestore({workspaceRevision:revision,
                    backup,password:restorePassword,safetyBackup:safety.backup,safetyPassword,fingerprint:review.approvalFingerprint,
                    accepted:true,safetySaved:saved}),result=>{
                    if(result.status==='workspace_restored'){
                        clearVerification();resetReview();setBackup('');setRestorePassword('');setSafetyPassword('');setExported(null);onRestored();
                    }else if(result.reason!=='RESTORE_PERSISTENCE_RESULT_UNKNOWN')resetReview();
                }),locked||!safetyExact||!saved,'primary'),
                action('Cancel restore review',()=>run(()=>session.cancelRestore(),result=>{if(result.status==='workspace_restore_cancelled'){clearVerification();resetReview();setRestorePassword('');setSafetyPassword('');}}),busy)))));
}
function WorkoutAdvicePanel({review,active,busy,onAccept,onClose}){
    const explanations={
        suggest_load_reduction:'The last two matching sets missed the rep range at the planned effort. A smaller available weight may help.',
        suggest_rep_cap:'Your previous matching set supports fewer reps at the planned effort. Keep the weight and use the reviewed rep count.',
        LIGHTER_WEIGHTS_OFF:'Your last two matching sets missed the rep range. Lighter weights below double progression are off for this program.',
        suggest_load_increase:'Your last set beat its reps with more in reserve than planned. A heavier weight keeps the next set at the planned effort.',
        suggest_rep_increase:'Your last set beat its reps with more in reserve than planned, and no heavier weight fits. Aim for more reps at the same weight.',
        REPEATED_SAME_LOAD_HARD_MISSES:'The last two matching sets were harder than planned. Try a longer rest before your next set.',
        COMPARABLE_SAME_LOAD_OBSERVATION_REQUIRED:'Log a comparable set with actual effort before reviewing a change.',
        COMPARABLE_SAME_LOAD_OBSERVATIONS_REQUIRED:'Two matching sets with actual effort are needed.',
        RETAIN_CURRENT_TARGET:'Your current target still fits the recorded sets.',
        PROTECTED_PENDING_TARGET:'This target is protected. Keep the plan unless you review a separate change.',
        BELOW_RANGE_CAPACITY_REVIEW:'Your last set suggests a lower capacity. No verified change is available here.',
        CURRENT_LOAD_UNAVAILABLE:'The current weight is not verified on this equipment.',
        UNMODIFIED_ACTIVE_REST_REQUIRED:'The previous countdown has changed or ended.',
        STRUCTURED_OR_TEMPORARY_REST_PROTECTED:'This rest interval is protected by the workout structure.',
        LIVE_POLICY_NOT_ENABLED:'Next-set coaching is turned off.',
        ADAPTIVE_REST_NOT_ENABLED:'Adaptive rest is turned off.',
        NO_PENDING_WORK:'No remaining working set needs a change.',
        COMPARABLE_SET_SEQUENCE_REQUIRED:'More comparable sets are needed.',
        NON_COMPARABLE_SET_ORDER:'The completed sets cannot be compared in order.',
        REPEATED_HARD_MISSES_REQUIRED:'There is no repeated hard miss to support longer rest.',
        REST_LIMIT_REACHED:'The rest interval is already at the supported limit.'
    };
    return h('div',{'data-workout-advice':true,className:'wpb-definitive-tuning'},
        h('h4',null,'Suggested change'),
        h('p',{className:'wpb-rewrite-support'},'Based on your recorded sets · today only'),
        ...['live','rest'].map(kind=>{
            const result=review[kind],a=result.advice,next=a&&active.rows.find(r=>r.id===a.rowId);
            const live=kind==='live',unit=a?.unit??next?.target.unit;
            const format=t=>t.load+' '+unit+' × '+t.reps;
            return h(UiCard,{key:kind,className:'wpb-rewrite-card wpb-definitive-tuning-card','data-tuning-kind':kind,'data-tuning-state':a?'proposal':'unavailable'},
                h('h4',null,a&&next&&live?'Set '+next.position+': '+format(a.from)+' → '+format(a.to)+'?':live?'Next set':'Rest interval'),
                h('p',null,explanations[result.reason]??'No verified change is available. Your plan stays the same.'),
                a&&h(Fragment,null,
                    h('div',{className:'wpb-definitive-tuning-evidence','data-tuning-evidence':true},a.evidence.map(e=>h('div',{key:e.rowId},h('strong',null,'Set '+e.position),h('span',null,target(e.actual??e))))),
                    h('div',{className:'wpb-definitive-tuning-comparison','data-tuning-comparison':true},
                        h('div',null,h('small',null,'Plan'),h('strong',null,live?format(a.from):a.plannedRestSeconds+' s')),
                        h('div',null,h('small',null,'Suggested'),h('strong',null,live?format(a.to):a.proposedRestSeconds+' s'))),
                    live&&next&&h('p',{className:'wpb-rewrite-support'},'Planned effort: '+(next.target.rir==null?'not set':next.target.rir+' RIR')+' · unchanged'),
                    h('p',{className:'wpb-rewrite-support'},live?'Verified available load. Today only — your program and logged sets stay the same.':'Only this active countdown changes; actual rest duration is not measured.'),
                    h('div',{className:'wpb-definitive-tuning-actions'},
                        action('Keep plan',onClose,busy,'outlined',{'data-tuning-keep':kind}),
                        action(live?(a.from.load!==a.to.load?'Use '+a.to.load+' '+unit:'Use '+a.to.reps+' reps'):'Use '+a.proposedRestSeconds+' s',()=>onAccept(kind,a.id),busy,'primary',{'data-tuning-use':kind}))));
        }),
        action('Close coaching review',onClose,busy,'text'));
}
function ExerciseAlternativesPanel({dashboard:d,busy,onGym,onBack,onReview,review,onAccept,onCancel,fromToday=false}){
    const [query,setQuery]=useState('');
    const name=id=>d.candidateNames?.[id]??exerciseName(id);
    const matches=d.candidates.filter(c=>name(c.exerciseId).toLowerCase().includes(query.toLowerCase()));
    return h('div',{'data-exercise-alternatives':true},
        action(fromToday?'Back to Today':'Back to plan',onBack,busy),
        fromToday&&h('p',{className:'wpb-rewrite-support','data-today-swap-scope':true},'This is a saved-plan replacement for eligible unissued weeks, not a one-workout substitution. Review the scope before applying. Return to Today to review equipment and starting weights again.'),
        section('Compatible exercise alternatives',h('div',null,
            h('h3',null,name(d.sourceExerciseId)),
            h('p',null,d.sourceWorkingSets+' working sets · '+d.prescription.reps.join('–')+' reps · '+d.prescription.rir+' RIR'),
            h('p',null,'Ranked by compatible movement, preserved dose, verified performance and reported preference. Catalog scores are not measured muscle growth.'),
            h('label',null,'Gym for exact history',h(UiField,{as:'select',value:d.gymId??'',disabled:busy,onChange:e=>onGym(e.target.value||null)},
                h('option',{value:''},'Default / no registered gym'),d.gyms.map(g=>h('option',{key:g.id,value:g.id},g.label)))),
            h('label',null,'Search compatible exercises',h(UiField,{value:query,disabled:busy,onChange:e=>setQuery(e.target.value)})),
            h('p',null,matches.length+' compatible alternatives · '+d.rejected.length+' excluded by policy'),
            matches.map(c=>h(UiCard,{key:c.exerciseId,className:'wpb-rewrite-card','data-alternative-id':c.exerciseId},
                h('h4',null,name(c.exerciseId)),
                c.exerciseId.startsWith('custom:')&&h(UiTag,null,'Personal exercise'),
                h('p',null,'Retains '+c.preservedWorkingSets+' working sets · '+label(c.history.status)),
                h('p',null,d.registeredCandidateIds.includes(c.exerciseId)?'Registered equipment at selected gym':'Equipment setup required'),
                (d.registeredCandidateSetups??[]).filter(v=>v.exerciseId===c.exerciseId).map(v=>h('p',{key:v.equipmentInstanceId,'data-swap-registered-setup':c.exerciseId,className:'wpb-rewrite-support'},
                    'History compared using default setup: '+setupScopeText(v,v.labels)+' · '+v.unit)),
                h('p',null,c.history.exposures+' comparable exposures · '+c.reportedFeedback.reportedExposures+' reported feedback entries'),
                h('p',null,'Load transfer requires separate review.'),
                d.replacementScope&&c.history.status!=='discomfort_review'&&action('Review replacement for unissued block',()=>onReview(c.exerciseId),busy||!!review))),
            !matches.length&&h('p',null,'No matching compatible exercise. Existing prescription stays unchanged.'),
            h('details',null,h(UiSummary,{variant:'disclosure'},'Why other exercises were excluded'),
                d.rejected.map(r=>h('p',{key:r.exerciseId},name(r.exerciseId)+' · '+label(r.reason)))),
            h('p',null,d.replacementScope?'Replacement requires an audited review of the eligible unissued weeks and explicit approval.':'This plan requires additional construction mapping before a swap can be applied. No automatic replacement.'),
            review&&h('div',{'data-swap-review':true},
                h('p',null,'Replacement: '+name(review.proposal.transition.swapRequest.exerciseSwap.exerciseId)+' · '+review.proposal.scopeWeekIds.length+' unissued weeks'),
                h('p',null,'All other rows and recorded workouts remain unchanged. The selected exercise becomes protected.'),
                action('Apply reviewed replacement',onAccept,busy,'primary'),action('Cancel replacement',onCancel,busy)))));
}
function WorkoutEquipmentPanel({dashboard:d,busy,review,onReview,onAccept,onCancel,onBack,onReadHistory,onInvalidate}){
    useEffect(()=>()=>onInvalidate(),[onInvalidate]);
    const [variant,setVariant]=useState(d.identity.equipmentInstanceId),[attachment,setAttachment]=useState(d.identity.attachmentId);
    const [calibration,setCalibration]=useState(''),[permissions,setPermissions]=useState({}),[setupHistory,setSetupHistory]=useState(null);
    const v=d.variants.find(x=>x.id===variant),locked=busy||!!review;
    const historyKey=JSON.stringify([d.identity.exerciseId,d.identity.gymId,variant,attachment,v?.unit]);
    const history=setupHistory?.key===historyKey?setupHistory.result:null;
    const previous=history?.workouts?.[0];
    const previousRows=(previous?.rows??[]).filter(r=>r.kind==='working'&&r.status==='performed'&&r.actual&&JSON.stringify([r.identity.exerciseId,r.identity.gymId,r.identity.equipmentInstanceId,r.identity.attachmentId,r.actual.unit])===historyKey);
    const options=[['allowPartial','Preserve completed sets and switch remaining work'],
        ['allowWarmups','Review warmups for the replacement equipment'],
        ['allowRampResize','Allow warmup row count to change'],
        ['allowWarmupRestart','Preserve completed warmups and start a new ramp'],
        ['allowTechnique','Review unstarted amplifier inventory'],
        ['allowLiveCoaching','Review live coaching inventory'],
        ['allowTopBackoff','Review existing top-set and back-off history']];
    const distinct=variant!==d.identity.equipmentInstanceId||attachment!==d.identity.attachmentId;
    const chooseVariant=id=>{
        if(locked||id===variant)return;
        const next=d.variants.find(x=>x.id===id);
        if(!next)return;
        setVariant(id);setAttachment(old=>next.attachments.includes(old)?old:next.defaultAttachmentId??'');setCalibration('');setSetupHistory(null);setPermissions({});
    };
    return h('div',{'data-workout-equipment':true},
        action('Back to workout',onBack,busy),
        section('Switch equipment',h('div',null,
            h('h3',null,exerciseName(d.identity.exerciseId)),
            h('p',{'data-switch-current-setup':true},'Current: '+d.gymLabel+' · '+equipmentSetupLabel(d.variants.find(x=>x.id===d.identity.equipmentInstanceId)??{id:d.identity.equipmentInstanceId})+' · '+attachmentChoiceLabel(d.identity.attachmentId,d.variants.find(x=>x.id===d.identity.equipmentInstanceId)?.attachments)),
            h('p',null,'Only equipment for the same movement in the current gym is eligible. Completed work and history stay separate.'),
            h(RegisteredAngleChoices,{variants:d.variants,value:variant,disabled:locked,onChange:chooseVariant}),
            h('label',null,'Equipment / angle setup',h(UiField,{as:'select',value:variant,disabled:locked,'data-switch-variant':true,onChange:e=>chooseVariant(e.target.value)},
                groupedSetupOptions(d.variants,d.identity.equipmentInstanceId))),
            h(AttachmentChoices,{ids:v?.attachments??[],value:attachment,disabled:locked,onChange:id=>{if(!locked&&id!==attachment&&v?.attachments.includes(id)){setAttachment(id);setCalibration('');setSetupHistory(null);setPermissions({});}}}),
            (v?.attachments.length??0)>1&&h('p',{className:'wpb-rewrite-support'},'Available attachments for this registered setup. Default: '+attachmentChoiceLabel(v.defaultAttachmentId,v.attachments)+'.'),
            v&&h('p',{'data-switch-selected-setup':true},'Selected: '+equipmentSetupLabel(v)+' · '+attachmentChoiceLabel(attachment,v.attachments)),
            v&&['lb','kg'].includes(v.unit)&&v.attachments.includes(attachment)&&h('div',{'data-switch-setup-history':true},
                action('View last sets on this setup',()=>onReadHistory({exerciseId:d.identity.exerciseId,equipmentScope:historyKey},result=>setSetupHistory({key:historyKey,result})),locked,'text'),
                history&&(history.status==='training_history_ready'&&previousRows.length?h('div',{'data-switch-setup-history-result':true},
                    h('strong',null,'Last recorded sets · '+(previous.completedDate??new Date(previous.finishedAt).toLocaleDateString())),
                    h('p',null,previousRows.map(r=>r.actual.load+' '+r.actual.unit+' × '+r.actual.reps+(r.actual.rir===null||r.actual.rir===undefined?'':' @ '+r.actual.rir+' RIR')).join(' · ')),
                    h('p',{className:'wpb-rewrite-support'},'Reference only. The reviewed engine targets may differ.')):
                    h('p',{'data-switch-setup-history-result':true,role:'status'},['HISTORY_EXERCISE_UNAVAILABLE','HISTORY_EQUIPMENT_SCOPE_UNAVAILABLE'].includes(history.reason)?
                        'No verified completed sets for this exact setup and unit.':'Exact setup history could not be verified.'))),
            distinct&&h('p',{className:'wpb-rewrite-support'},'Changing the setup clears the entered load, previous history preview and advanced permissions. Review permissions again for the selected setup. Prior performance is only used for this exact setup.'),
            h('label',null,'Calibration load for new equipment ('+(v?.unit??'unit')+')',h(UiField,{type:'number',min:.01,step:'.01',value:calibration,
                disabled:locked,'data-switch-calibration':true,onChange:e=>setCalibration(e.target.value)})),
            h('p',null,'Leave calibration blank when using verified prior performance. New equipment requires a reviewed available load.'),
            h('details',null,h('summary',null,'Advanced review permissions'),
                options.map(([key,title])=>h('label',{key},h(UiField,{type:'checkbox',checked:permissions[key]===true,disabled:locked,'data-switch-permission':key,
                    onChange:e=>setPermissions(old=>({...old,[key]:e.target.checked}))}),title))),
            action('Review equipment switch',()=>onReview({equipmentInstanceId:variant,attachmentId:attachment,
                ...(calibration!==''?{calibrationLoad:Number(calibration)}:{}),...permissions}),locked||!v||!distinct||!v.attachments.includes(attachment),'primary'),
            d.sourceEventId&&action('Review undo of latest switch',()=>onReview({sourceEventId:d.sourceEventId}),locked))),
        review&&section('Review equipment targets',h(UiReviewBody,{'data-workout-equipment-review':true},
            h('p',null,review.status==='equipment_switch_undo_review'?'Restore previous equipment targets':'New equipment: '+equipmentSetupLabel(v??{id:variant})+' · '+attachmentChoiceLabel(attachment,v?.attachments)),
            review.progressionReason&&h('p',null,label(review.progressionReason)),
            review.preservedRowIds?.length>0&&h('p',null,review.preservedRowIds.length+' completed rows preserved'),
            (review.targets??review.restoredTargets??[]).map(t=>h('p',{key:t.rowId},target(t.target))),
            review.rampReplacement&&h('p',null,'Warmup rows: '+review.rampReplacement.removedRowIds.length+' replaced by '+review.rampReplacement.addedRows.length),
            review.rampUndo&&h('p',null,'Restore '+review.rampUndo.restoreRows.length+' previous warmup rows'),
            action('Apply reviewed equipment change',onAccept,busy,'primary'),action('Cancel equipment review',onCancel,busy))));
}
function NoteEditor({note=null,scope,busy,onSave,initialText='',initialPinned=false}){
    const [text,setText]=useState(note?.text??initialText),[pinned,setPinned]=useState(note?.pinned??initialPinned);
    return h('form',{'data-note-form':note?.id??'new',onSubmit:e=>{
        e.preventDefault();
        if(text.trim())onSave({action:'save',noteId:note?.id??null,noteRevision:note?.revision??0,text,pinned});
    }},
        h('label',null,'Training note',h(UiField,{as:'textarea',name:'noteText',value:text,required:true,maxLength:4000,disabled:busy,
            onChange:e=>setText(e.target.value)})),
        scope.kind==='exercise'&&h('label',{className:'wpb-note-pin-choice'},h(UiField,{type:'checkbox',name:'pinned',checked:pinned,disabled:busy,
            onChange:e=>setPinned(e.target.checked)}),'Pin to this exercise across workouts'),
        action(note?'Save note changes':'Save note',undefined,busy||!text.trim(),'primary',{type:'submit'}));
}
function ArchivedNoteLinkEditor({row,targets,busy,locked,review,onReview,onAccept,onCancel,onOpen}){
    const [target,setTarget]=useState(row.link?.targetExerciseId??'');
    const saved=row.link?.targetExerciseId??null,proposed=review?.proposal.request.event.value.targetExerciseId;
    const name=id=>targets.find(t=>t.id===id)?.name??id;
    return h('div',{'data-archived-note-link':row.exerciseId},
        saved&&h('p',{'data-linked-target':saved},'Reviewed reference link: '+name(saved)),
        h('p',{className:'wpb-rewrite-support'},'Optional reference link only. This does not merge movement identities, copy notes, alter setup or change training history.'),
        h('label',null,'Current exercise for reference',h(UiField,{as:'select',value:target,disabled:busy||locked||!!review,'data-note-link-target':true,onChange:e=>setTarget(e.target.value)},
            h('option',{value:''},'Choose an exercise'),targets.map(t=>h('option',{key:t.id,value:t.id},t.name)))),
        action('Review reference link',()=>onReview({sourceExerciseId:row.exerciseId,targetExerciseId:target},row.link?.eventId??null),busy||locked||!!review||!target||target===saved,'tonal'),
        saved&&action('Review removal of reference link',()=>onReview({sourceExerciseId:row.exerciseId,targetExerciseId:null},row.link?.eventId??null),busy||locked||!!review,'text'),
        saved&&targets.some(t=>t.id===saved)&&action('Open linked exercise notes',()=>onOpen(saved),busy||!!review,'text'),
        review&&h('div',{'data-note-link-review':true},
            h('p',null,'Original ID: '+row.exerciseId),
            h('p',null,proposed?'Link reference to '+name(proposed):'Remove the reference link. Original data stays preserved.'),
            h('p',null,'Only the reviewed reference link is saved. No original or current note, setup, program or history is changed.'),
            action('Confirm reference link',onAccept,busy,'primary'),action('Cancel reference link',onCancel,busy,'text')));
}
function ArchivedNoteInventory({inventory:d,busy,onLoad,onOpen,review,locked,onReview,onAccept,onCancel}){
    const [query,setQuery]=useState(d?.query??''),[filter,setFilter]=useState(d?.filter??'all');
    const reload=(offset=0)=>onLoad({offset,query,filter});
    return section('Original exercise notes and setup',h('div',{'data-archived-note-inventory':true},
        h('p',{className:'wpb-rewrite-support'},'Review preserved original notes, including retired exercise IDs. Nothing here automatically changes training or equipment.'),
        !d?action('Review original note inventory',()=>reload(),busy,'tonal'):
        h('div',null,
            h('dl',{'data-archived-note-counts':true,...Object.fromEntries(Object.entries(d.counts).map(([k,v])=>['data-count-'+k,v]))},
                Object.entries(d.counts).map(([k,v])=>h('div',{key:k},h('dt',null,({total:'Original exercise IDs',matched:'Exact catalog matches',unmatched:'Unmatched IDs',review:'Format requires review',notes:'Original note keys',setup:'Original setup keys'})[k]),h('dd',null,v)))),
            h('form',{onSubmit:e=>{e.preventDefault();reload();}},
                h('label',null,'Original exercise ID or name',h(UiField,{value:query,maxLength:160,disabled:busy,onChange:e=>setQuery(e.target.value),'data-archived-note-query':true})),
                h('label',null,'Original note filter',h(UiField,{as:'select',value:filter,disabled:busy,onChange:e=>setFilter(e.target.value),'data-archived-note-filter':true},
                    [['all','All original IDs'],['matched','Exact catalog matches'],['unmatched','Unmatched IDs'],['review','Requires format review']].map(([id,name])=>h('option',{key:id,value:id},name)))),
                action('Apply original note filters',undefined,busy,'tonal',{type:'submit'}),
                action('Clear original note filters',()=>{setQuery('');setFilter('all');onLoad({offset:0,query:'',filter:'all'});},busy,'text')),
            h('p',{'data-archived-note-total':d.total,role:'status'},d.total+' matching original exercise IDs'),
            d.rows.map(r=>h('details',{key:r.exerciseId,'data-archived-note-row':r.exerciseId},
                h('summary',null,r.name+' · '+(r.matched?'Exact catalog match':'Unmatched original ID')),
                h('p',null,'Original ID: '+r.exerciseId),
                r.issue?h('p',null,'Original format requires review. The original archive remains intact.'):
                    r.reference?h('div',null,r.reference.text&&h('p',null,r.reference.text),
                        h('dl',null,r.reference.setup.map(f=>h('div',{key:f.key},h('dt',null,f.key),h('dd',null,f.value))))):h('p',null,'No nonempty note or setup values.'),
                !r.matched&&h('p',null,'No exact current exercise identity. Any reviewed reference link is informational only.'),
                r.matched&&!r.issue&&action('Open exact exercise notes',()=>onOpen(r.exerciseId),busy,'text'),
                !r.matched&&!r.issue&&r.reference&&h(ArchivedNoteLinkEditor,{key:r.exerciseId+':'+(r.link?.eventId??'new'),row:r,targets:d.targets??[],busy,locked:d.activeWorkout||locked||!!(review&&review.proposal.request.event.value.sourceExerciseId!==r.exerciseId),
                    review:review?.proposal.request.event.value.sourceExerciseId===r.exerciseId?review:null,onReview,onAccept,onCancel,onOpen}))),
            h('div',null,action('Previous original note page',()=>onLoad({offset:Math.max(0,d.offset-d.limit),query:d.query,filter:d.filter}),busy||d.offset===0,'text'),
                action('Next original note page',()=>onLoad({offset:d.offset+d.limit,query:d.query,filter:d.filter}),busy||!d.hasMore,'text')))));
}
function ExerciseSetupEditor({exerciseId,saved,archived,busy,locked,review,onReview,onAccept,onCancel}){
    const [draft,setDraft]=useState(null);
    const current=saved?.fields??[],editing=draft!==null;
    const proposed=review?.proposal.request.event.value.fields;
    const changed=editing&&JSON.stringify(draft)!==JSON.stringify(current);
    const available=!saved&&Array.isArray(archived)&&archived.length>0&&validExerciseSetupFields(archived);
    const blocked=busy||locked||!!review;
    const update=(i,k,v)=>setDraft(old=>old.map((f,j)=>j===i?{...f,[k]:v}:f));
    const reviewDraft=()=>{if(changed&&validExerciseSetupFields(draft))onReview({exerciseId,fields:draft},saved?.eventId??null);};
    return section('Exercise setup cues',h('div',{'data-exercise-setup':exerciseId},
        h('p',{className:'wpb-rewrite-support'},'Saved setup reminders follow this exercise across workouts. Verify them against the actual machine. They never assign equipment or change weights.'),
        h('p',{className:'wpb-rewrite-support'},'Examples: seat height, back pad, cable notch, handle orientation or foot position. Leave unknown settings blank; register a separate physical setup only when you deliberately want separate progression.'),
        h('dl',{'data-saved-exercise-setup':true},current.map(f=>h('div',{key:f.key},h('dt',null,f.key),h('dd',null,f.value)))),
        !current.length&&h('p',null,'No saved setup cues.'),
        !editing&&!review&&action('Edit setup cues',()=>setDraft(current.map(f=>({...f}))),blocked,'tonal'),
        available&&!editing&&!review&&action('Copy original setup to draft',()=>setDraft(archived.map(f=>({...f}))),blocked,'tonal',{'data-copy-original-setup':true}),
        editing&&h('form',{'data-setup-draft':true,onSubmit:e=>{e.preventDefault();reviewDraft();}},
            draft.map((f,i)=>h('div',{key:i,'data-setup-field':i},
                h('label',null,'Setup field '+(i+1),h(UiField,{value:f.key,maxLength:160,disabled:blocked,onChange:e=>update(i,'key',e.target.value)})),
                h('label',null,'Setup value '+(i+1),h(UiField,{value:f.value,maxLength:4000,disabled:blocked,onChange:e=>update(i,'value',e.target.value)})),
                action('Remove setup field '+(i+1),()=>setDraft(old=>old.filter((_,j)=>j!==i)),blocked,'text'))),
            action('Add setup field',()=>setDraft(old=>[...old,{key:'',value:''}]),blocked||draft.length>=32,'tonal',{type:'button'}),
            action('Review setup cues',undefined,blocked||!changed||!validExerciseSetupFields(draft),'primary',{type:'submit'}),
            action('Discard setup draft',()=>setDraft(null),blocked,'text',{type:'button'})),
        review&&h(UiReviewBody,{'data-setup-review':true},
            h('p',null,'Review saved setup reminders. No equipment assignment, inventory, prescriptions or completed work will change.'),
            proposed.length?h('dl',null,proposed.map(f=>h('div',{key:f.key},h('dt',null,f.key),h('dd',null,f.value)))):h('p',null,'Remove all saved setup cues.'),
            action('Confirm setup cues',onAccept,busy,'primary'),action('Cancel setup review',onCancel,busy,'text'))));
}
function ExerciseLibraryNotes({exerciseId,dashboard:d,busy,locked,onLoad,onSave}){
    const [draft,setDraft]=useState(null);
    useEffect(()=>{setDraft(null);},[d?.workspaceRevision]);
    const archived=d?.archived,copyAvailable=!!archived?.text.trim()&&!d?.notes.some(n=>n.text===archived.text&&n.pinned);
    return section('Exercise notes',h('div',{'data-library-exercise-notes':exerciseId},
        h('p',{className:'wpb-rewrite-support'},'Pinned notes follow this exercise across workouts. They do not change prescribed loads or equipment.'),
        !d?action('Load exercise notes',onLoad,busy,'tonal'):h('div',null,
            d.archiveIssue&&h('p',{role:'status'},'Original note or setup requires review. The original archive remains unchanged.'),
            archived&&h('div',{'data-archived-exercise-note':exerciseId},
                h('h3',null,'Original pinned note and setup'),
                archived.text&&h('p',null,archived.text),
                archived.setup.length>0&&h('dl',null,archived.setup.map(f=>h('div',{key:f.key},h('dt',null,f.key),h('dd',null,f.value)))),
                h('p',{className:'wpb-rewrite-support'},'Reference from the original app under this exact exercise ID. Setup text is not a verified equipment assignment.'),
                copyAvailable&&action('Copy original pinned note to draft',()=>setDraft({text:archived.text,pinned:true}),busy||locked||!!draft,'tonal',{'data-copy-archived-note':true})),
            (d.linked??[]).map(ref=>h('details',{key:ref.exerciseId,'data-linked-original-note':ref.exerciseId},
                h('summary',null,'Linked original reference · '+ref.exerciseId),
                ref.text&&h('p',null,ref.text),
                h('dl',null,ref.setup.map(f=>h('div',{key:f.key},h('dt',null,f.key),h('dd',null,f.value)))),
                h('p',{className:'wpb-rewrite-support'},'Reviewed reference only. Original movement history and equipment remain separate.'),
                !!ref.text.trim()&&!d.notes.some(n=>n.text===ref.text&&n.pinned)&&action('Copy linked note to draft',()=>setDraft({text:ref.text,pinned:true}),busy||locked||!!draft||d.activeWorkout,'tonal'))),
            locked||d.activeWorkout?h('p',null,'Finish the active workout or pending review before editing notes here.'):
                h('div',null,
                    draft&&h('div',{'data-archived-note-draft':true},h('p',null,'Review the copied text before saving a new pinned note.'),action('Discard copied note draft',()=>setDraft(null),busy,'text')),
                    h(NoteEditor,{key:d.workspaceRevision+':'+(draft?'copy':'new'),scope:d.scope,busy,onSave,initialText:draft?.text??'',initialPinned:draft?.pinned??false}),
                    d.notes.map(n=>h(UiCard,{key:n.id,'data-library-saved-note':n.id,className:'wpb-rewrite-card'},
                        h('p',null,n.pinned?'Pinned exercise note':'Saved note'),h('p',null,n.text),
                        h('details',null,h('summary',null,'Edit note'),h(NoteEditor,{key:n.revision,note:n,scope:d.scope,busy,onSave}),
                            action('Delete note',()=>onSave({action:'delete',noteId:n.id,noteRevision:n.revision}),busy))))))));
}
function ExerciseFeedbackForm({row,busy,onSave}){
    const ratings=['low','moderate','high'],discomfort=['none','mild','limiting'],preference=['avoid','neutral','prefer'];
    const options=row.straightSetReport?{fatigue:ratings,discomfort,stimulus:ratings,preference}:
        {stimulus:ratings,fatigue:ratings,discomfort,preference};
    const [feedback,setFeedback]=useState(row.event?.feedback??{});
    const changed=Object.keys(options).some(k=>(feedback[k]??'')!==(row.event?.feedback?.[k]??''));
    return h('form',{'data-exercise-feedback':row.slotId,onSubmit:e=>{
        e.preventDefault();const values=Object.fromEntries(Object.entries(feedback).filter(([,v])=>!!v));
        if(changed&&Object.keys(values).length)onSave({slotId:row.slotId,previousEventId:row.event?.id??null,feedback:values});
    }},
        h('h3',null,exerciseName(row.exerciseId)),
        row.straightSetReport&&h('p',{className:'wpb-rewrite-support','data-straight-feedback':row.slotId,role:'status'},
            row.straightSetReport.missing.length?'For your next straight-set review, you can report '+row.straightSetReport.missing.join(' and ')+'.':
            'Fatigue and discomfort saved for these straight sets. Returning to drop sets or myo reps still requires a separate review.'),
        h('div',{className:'wpb-feedback-fields'},Object.entries(options).map(([k,values])=>h('label',{key:k},label(k),h(UiField,{as:'select',name:k,value:feedback[k]??'',disabled:busy,
            onChange:e=>setFeedback(old=>({...old,[k]:e.target.value}))},h('option',{value:''},'Not reported'),
            values.map(v=>h('option',{key:v,value:v},label(v))))))),
        action('Save exercise feedback',undefined,busy||!changed||!Object.values(feedback).some(Boolean),'primary',{type:'submit'}),
        row.event?.feedback&&action('Clear feedback',()=>onSave({slotId:row.slotId,previousEventId:row.event.id,feedback:null}),busy));
}
function WorkoutNotesPanel({dashboard:d,busy,onScope,onSave,onFeedback,onBack,feedbackLocked,newNoteVersion,focusSlot,inDialog=false}){
    const panel=useRef(null),focused=useRef(false);
    useLayoutEffect(()=>{
        if(!focusSlot||busy||feedbackLocked||focused.current)return;
        const form=[...panel.current.querySelectorAll('[data-exercise-feedback]')].find(el=>el.dataset.exerciseFeedback===focusSlot);
        const report=d.feedback.find(r=>r.slotId===focusSlot)?.straightSetReport;
        if(!form||!report)return;
        focused.current=true;
        form.scrollIntoView({block:'center',behavior:'instant'});
        form.elements[report.missing[0]??'fatigue'].focus({preventScroll:true});
    },[focusSlot,d,busy,feedbackLocked]);
    return h('div',{ref:panel,'data-workout-notes':true},
        !inDialog&&action(d.finished?'Back to history':'Back to workout',onBack,busy),
        (inDialog?(_title,children)=>children:section)('Training notes',h('div',{className:inDialog?'wpb-compact-note-body':undefined},
            h('p',{className:'wpb-rewrite-support'},inDialog?'Keep a note for this workout or pin it to the exercise.':'Session notes belong to this workout. Exercise notes carry across workouts and can be pinned. Notes do not change your targets.'),
            h('label',null,inDialog?'Save note to':'Note scope',h(UiField,{as:'select','data-note-scope':true,value:d.exerciseId??'',disabled:busy,
                onChange:e=>onScope(e.target.value||null)},h('option',{value:''},'This workout'),
                d.exercises.map(v=>h('option',{key:v,value:v},label(v))))),
            h(NoteEditor,{key:JSON.stringify([d.workoutId,d.exerciseId,newNoteVersion]),scope:d.scope,busy,onSave}),
            d.notes.map(n=>h(UiCard,{key:n.id,'data-saved-note':n.id,className:'wpb-rewrite-card'},
                h('p',null,n.pinned?'Pinned exercise note':'Saved note'),
                h('p',null,n.text),
                h('details',null,h('summary',null,'Edit note'),
                    h(NoteEditor,{key:n.revision,note:n,scope:d.scope,busy,onSave}),
                    action('Delete note',()=>onSave({action:'delete',noteId:n.id,noteRevision:n.revision}),busy)))))),
        d.finished&&section('Exercise feedback',h('div',null,
            h('p',null,'Feedback is optional. It helps with future coaching reviews. Saving it won’t change your current targets.'),
            feedbackLocked&&h('p',null,'Finish the active workout before changing historical feedback.'),
            d.feedback.map(r=>h(ExerciseFeedbackForm,{key:r.slotId+':'+(r.event?.id??''),row:r,busy:busy||feedbackLocked,onSave:onFeedback})))));
}
// Calendar navigation is a presentation shortcut to the same revision-bound
// history query. A date never implies a completed session until the query returns.
function historyCivilDate(value,timeZone){
    if(!Number.isFinite(value))return '';
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:timeZone??'UTC',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(value).map(p=>[p.type,p.value]));
    const iso=parts.year+'-'+parts.month+'-'+parts.day;
    return dayNumber(iso)===null?'':iso;
}
function HistoryCalendarNavigation({history,draft,busy,onRange}){
    const initial=draft.from||draft.to||historyCivilDate(history.workouts[0]?.finishedAt,history.timeZone)||historyCivilDate(Date.now(),history.timeZone);
    const [day,setDay]=useState(initial),[month,setMonth]=useState(initial.slice(0,7));
    const first=month+'-01';
    const nextFirst=dayNumber(first)===null?null:addCalendarDays(first,32)?.slice(0,7)+'-01';
    const last=month==='9999-12'?'9999-12-31':nextFirst?addCalendarDays(nextFirst,-1):null;
    const validMonth=dayNumber(first)!==null&&last!==null;
    const applied=history.filter??{from:'',to:'',planId:''};
    const stepDay=direction=>{const target=dayNumber(day)===null?null:addCalendarDays(day,direction);return target&&target>='1900-01-01'&&target<='9999-12-31'?target:null;};
    const stepMonth=direction=>{if(!validMonth)return null;const target=direction<0?addCalendarDays(first,-1):month==='9999-12'?null:nextFirst;
        return target&&target>='1900-01-01'&&target<='9999-12-31'?target.slice(0,7):null;};
    const moveDay=direction=>{const d=stepDay(direction);if(d){setDay(d);setMonth(d.slice(0,7));onRange(d,d);}};
    const moveMonth=direction=>{const m=stepMonth(direction);if(m){const start=m+'-01',end=m==='9999-12'?'9999-12-31':addCalendarDays(addCalendarDays(start,32).slice(0,7)+'-01',-1);setMonth(m);setDay(start);onRange(start,end);}};
    return h('details',{'data-history-calendar-navigation':true},
        h(UiSummary,{variant:'disclosure'},'Calendar navigation'),
        h('p',{className:'wpb-rewrite-support'},'Jump to a day or a month in '+(history.timeZone??'UTC')+'. Results include all verified matching workouts, not just the current page. Original archive records remain separate.'),
        h('label',null,'Calendar day',h(UiField,{type:'date',min:'1900-01-01',max:'9999-12-31',value:day,disabled:busy,onChange:e=>setDay(e.target.value),'data-history-calendar-day':true})),
        action('Show calendar day',()=>onRange(day,day),busy||dayNumber(day)===null,'tonal'),
        h('div',{className:'wpb-rewrite-management-actions'},action('Previous day',()=>moveDay(-1),busy||!stepDay(-1),'text'),action('Next day',()=>moveDay(1),busy||!stepDay(1),'text')),
        h('label',null,'Calendar month',h(UiField,{type:'month',min:'1900-01',max:'9999-12',value:month,disabled:busy,onChange:e=>setMonth(e.target.value),'data-history-calendar-month':true})),
        action('Show calendar month',()=>onRange(first,last),busy||!validMonth,'tonal'),
        h('div',{className:'wpb-rewrite-management-actions'},action('Previous month',()=>moveMonth(-1),busy||!stepMonth(-1),'text'),action('Next month',()=>moveMonth(1),busy||!stepMonth(1),'text')),
        action('All dates in selected program',()=>onRange('',''),busy||(!applied.from&&!applied.to&&!draft.from&&!draft.to),'text'));
}
// Explicit local export of one verified replayed workout, not a backup.
function WorkoutHistoryExport({workout,revision,busy}){
    const [prepared,setPrepared]=useState(null);
    const current=!busy&&prepared?.revision===revision?prepared:null;
    const values=t=>t?{load:t.load??null,unit:t.unit??null,reps:t.reps??null,rir:t.rir??null}:null;
    const prepare=()=>{
        if(busy||!Number.isSafeInteger(revision))return;
        const rows=workout.rows.map(r=>({
            rowId:r.id,exerciseId:r.identity.exerciseId,slotId:r.identity.slotId,
            gymId:r.identity.gymId,equipmentInstanceId:r.identity.equipmentInstanceId,attachmentId:r.identity.attachmentId,
            kind:r.kind,position:r.position??null,status:r.status,
            supplemental:r.manualSupplementalSet===true,manualAmplifier:r.manualAmplifier===true,
            techniqueType:r.techniqueType??null,stage:r.stage??null,
            issued:values(r.issuedTarget),actual:r.status==='performed'?values(r.actual):null
        }));
        setPrepared({revision,bytes:JSON.stringify({schemaVersion:1,source:'verified_replayed_workout',workoutId:workout.workoutId,
            planId:workout.planId,dayId:workout.dayId,finishedAt:workout.finishedAt,rows},null,2),count:rows.length});
    };
    return h('details',{'data-history-export':workout.workoutId},
        h(UiSummary,{variant:'disclosure'},'Export this workout'),
        h('p',{className:'wpb-rewrite-support'},'Local unencrypted JSON with this workout’s date, exercise and equipment identifiers, issued targets and actual recorded rows. Does not include notes, profile, original archive, or other workouts. Share only if you intend to disclose these training details. Not a restorable backup.'),
        action('Prepare workout export',prepare,busy,'tonal'),
        current&&h('div',{'data-history-export-ready':true},
            h('p',{role:'status'},current.count+' recorded rows ready for download.'),
            h(BackupDownload,{bytes:current.bytes,name:'pursuit-iron-workout.json',caption:'Download workout JSON'}),
            action('Discard workout export',()=>setPrepared(null),busy,'text')));
}
function ReceiptRepairPanel({workoutId,result,busy,locked,onReview,onAccept,onCancel}){
    const selected=result?.workoutId===workoutId?result:null;
    const pending=selected?.status==='receipt_repair_review';
    const groups={coachingReceipts:'Progression records',extensionReceipts:'Training technique records',warmupReceipts:'Warm-up records'};
    return h('details',{'data-history-receipt-repair':workoutId},
        h(UiSummary,{variant:'disclosure'},'Check derived training records'),
        h('p',{className:'wpb-rewrite-support'},'Check this saved workout for missing derived progression, technique or warm-up records. Only exact replay from recorded events is supported. Conflicting records and original archive entries cannot be repaired here.'),
        !pending&&action('Check workout records',onReview,busy||locked,'tonal',{'data-receipt-repair-action':'check'}),
        selected?.status==='receipt_repair_not_needed'&&h('p',{role:'status','data-receipt-repair-not-needed':true},'No repair needed.'),
        pending&&h('div',{'data-receipt-repair-review':true},
            h('h4',null,'Review record repair'),
            h('dl',null,Object.entries(groups).map(([key,title])=>h('div',{key},
                h('dt',null,title),h('dd',{'data-receipt-repair-count':key,'data-missing-count':selected.missing[key].length},
                    selected.missing[key].length+' missing'+(selected.orderRepair.includes(key)?' · order correction':'') )))),
            h('p',null,'Only missing or out-of-order derived records will be restored. Actual recorded sets, issued targets, plan and original archive stay unchanged. No new PR notification.'),
            action('Apply reviewed record repair',onAccept,busy,'primary',{'data-receipt-repair-action':'apply'}),
            action('Cancel record repair',onCancel,busy,'text',{'data-receipt-repair-action':'cancel'})));
}
function HistoryPanel({history,busy,onPage,onReview,review,onAccept,onCancel,onNotes,receiptRepair,onCheckReceipts,onApplyReceipts,onCancelReceipts}){
    const receiptPending=receiptRepair?.status==='receipt_repair_review';
    const locked=!!review||receiptPending;
    const emptyFilter={from:'',to:'',planId:'',exerciseId:'',workoutId:'',equipmentScope:''};
    const [draft,setDraft]=useState({...emptyFilter,...history.filter});
    const archiveProgramId=history.archive.programId??'';
    const applied={...emptyFilter,...history.filter};
    const invalid=!!(draft.from&&draft.to&&draft.from>draft.to);
    const changed=Object.keys(emptyFilter).some(key=>draft[key]!==applied[key]);
    const movements=[...(history.historyExercises??[])].sort((a,b)=>(a.recordedName??exerciseName(a.id)).localeCompare(b.recordedName??exerciseName(b.id))||a.id.localeCompare(b.id));
    const update=(key,value)=>setDraft(old=>({...old,[key]:value,...(key==='exerciseId'?{equipmentScope:''}:{})}));
    const scopeOptions=(history.historyEquipmentScopeIndex??history.historyEquipmentScopes??[]).filter(s=>s.exerciseId===draft.exerciseId);
    const historyPeers=setupScopePeers(history.historyEquipmentScopeIndex??history.historyEquipmentScopes??[],'labels');
    const scopeLabel=s=>setupScopeText(s,s.labels,historyPeers)+' · '+s.unit+
        (s.labels&&!s.labels.gymActive?' · inactive gym':'')+(s.labels&&!s.labels.equipmentActive?' · retired':'');
    const date=value=>Number.isFinite(value)&&!Number.isNaN(new Date(value).valueOf())?
        new Date(value).toLocaleString(): 'Date unavailable';
    const isMatchingRow=row=>!!applied.exerciseId&&row.kind==='working'&&row.status==='performed'&&!!row.actual&&row.identity.exerciseId===applied.exerciseId&&
        (!applied.equipmentScope||JSON.stringify([row.identity.exerciseId,row.identity.gymId,row.identity.equipmentInstanceId,row.identity.attachmentId,row.actual.unit])===applied.equipmentScope);
    const equipmentContext=(workout,row)=>{
        const resolved=workout.equipmentLabelsByRowId?.[row.id];
        const identity=row.identity,raw=identity.gymId+' / '+identity.equipmentInstanceId+' / '+identity.attachmentId;
        return h('div',{className:'wpb-history-equipment-context','data-history-equipment-context':row.id},
            resolved?h('p',{className:'wpb-rewrite-support','data-history-equipment-label':true},
                'Current registry: '+setupScopeText(identity,resolved,historyPeers)+
                (!resolved.gymActive?' · inactive gym':'')+(!resolved.equipmentActive?' · retired equipment':'')):
                h('p',{className:'wpb-rewrite-support','data-history-equipment-unresolved':true},'Equipment label unavailable in the current registry.'),
            h('details',{'data-history-equipment-identifiers':true},h(UiSummary,{variant:'inline-disclosure'},'Recorded equipment IDs'),h('p',{className:'wpb-rewrite-support','data-history-equipment-ids':true},raw)));
    };
    const historyTarget=(row,t)=>physicalTarget(row.identity.exerciseId,t);
    const historyPosition=row=>row.manualSupplementalSet?'Added set '+row.position:row.kind==='extension'?(row.techniqueType==='drop_set'?'Drop':row.techniqueType==='lengthened_partials'?'Lengthened partials':row.techniqueType==='myo_reps'?'Myo':row.techniqueType==='rest_pause'?'Rest-pause':label(row.techniqueType)||'Extension')+' stage '+row.stage:(row.position??row.kind);
    const showMatchingRows=event=>{
        const control=event.currentTarget,card=control.closest('[data-history-workout]'),details=card?.querySelector('[data-history-recorded-rows]');
        const requested=control.dataset.historyInspectRow;
        const matches=[...(details?.querySelectorAll('[data-history-matching-row]')??[])];
        const row=requested?matches.find(el=>el.dataset.historyMatchingRow===requested):matches[0];
        const heading=row?.querySelector('h4');
        if(!details||!heading)return;
        details.open=true;
        heading.focus({preventScroll:true});
        heading.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    };
    const pager=(offset,more,next,prev)=>h('div',null,
        action('Previous page',prev,busy||locked||offset===0),
        action('Next page',next,busy||locked||!more));
    return h('div',{'data-training-history':true,'data-history-applied-equipment-scope':applied.equipmentScope},
        section('Completed workouts',h('div',null,
            h(HistoryCalendarNavigation,{history,draft,busy:busy||locked,onRange:(from,to)=>{
                const filter={...draft,from,to};setDraft(filter);onPage(0,history.archive.offset,filter);
            }}),
            h('form',{'data-history-filter':true,onSubmit:e=>{e.preventDefault();if(!invalid&&changed&&!busy&&!locked)onPage(0,history.archive.offset,draft);}},
                h('label',null,'From date',h(UiField,{type:'date',value:draft.from,disabled:busy||locked,onChange:e=>update('from',e.target.value)})),
                h('label',null,'Through date',h(UiField,{type:'date',value:draft.to,disabled:busy||locked,onChange:e=>update('to',e.target.value)})),
                h('label',null,'Program',h(UiField,{as:'select',value:draft.planId,disabled:busy||locked,onChange:e=>update('planId',e.target.value)},
                    h('option',{value:''},'All programs'),(history.historyPlans??[]).map(p=>h('option',{key:p.id,value:p.id},p.name)))),
                h('label',null,'Exercise performed',h(UiField,{as:'select',value:draft.exerciseId,disabled:busy||locked,'data-history-exercise-filter':true,onChange:e=>update('exerciseId',e.target.value)},
                    h('option',{value:''},'All exercises'),movements.map(m=>h('option',{key:m.id,value:m.id},m.recordedName??exerciseName(m.id))))),
                draft.exerciseId&&scopeOptions.length>0&&h('label',null,'Recorded equipment and unit',
                    h(UiField,{as:'select',value:draft.equipmentScope,disabled:busy||locked,'data-history-equipment-filter':true,onChange:e=>update('equipmentScope',e.target.value)},
                        h('option',{value:''},'All equipment and units'),scopeOptions.map(s=>h('option',{key:s.key,value:s.key},scopeLabel(s))))),
                draft.equipmentScope&&scopeOptions.some(s=>s.key===draft.equipmentScope)&&
                    h('p',{className:'wpb-rewrite-support wpb-history-full-scope','data-history-selected-equipment':true},
                        (draft.equipmentScope===applied.equipmentScope?'Applied equipment: ':'Selected equipment: ')+scopeLabel(scopeOptions.find(s=>s.key===draft.equipmentScope))),
                draft.exerciseId&&scopeOptions.length===0&&h('p',{className:'wpb-rewrite-support'},'No recorded equipment scope is available for this exercise.'),
                invalid&&h('p',{role:'status'},'The through date cannot precede the from date.'),
                action('Apply history filters',undefined,busy||locked||invalid||!changed,'tonal',{type:'submit'}),
                action('Clear history filters',()=>{setDraft(emptyFilter);onPage(0,history.archive.offset,emptyFilter);},busy||locked||(!changed&&!Object.values(applied).some(Boolean)),'text',{type:'button'}),
                h('p',{className:'wpb-rewrite-support'},'Dates use '+(history.timeZone??'UTC')+'. Exercise filtering matches performed working sets. Optionally narrow by recorded gym, machine, attachment and unit. All rows in matching workouts are retained; original archive records remain separate.')),
            applied.workoutId&&h('div',{'data-history-exact-workout':applied.workoutId},
                h('p',{className:'wpb-rewrite-support'},'Showing the exact selected workout.'),
                action('Show all completed workouts',()=>{setDraft(emptyFilter);onPage(0,history.archive.offset,emptyFilter);},busy||locked,'text')),
            h('p',{'data-history-match-count':history.total,role:'status'},history.total+' of '+(history.allTotal??history.total)+' completed workouts'),
            history.workouts.length===0&&h('p',null,'No verified completed workouts match this page and filter.'),
            history.workouts.map(w=>h(UiCard,{key:w.workoutId,'data-history-workout':w.workoutId,className:'wpb-rewrite-card'},
                h('h3',null,(w.freestyle?'Freestyle':label(w.dayId))+' · '+date(w.finishedAt)),
                h('p',{className:'wpb-rewrite-support'},(w.freestyle?'Unscheduled workout':history.historyPlans.find(p=>p.id===w.planId)?.name??w.planId)+' · '+w.rows.filter(r=>r.kind==='working'&&r.status==='performed').length+' performed working rows'),
                w.freestyleProgression&&h('details',{'data-history-freestyle-progression':true},
                    h(UiSummary,{variant:'disclosure'},'Approved routine progression'),
                    h('p',null,'These were the reviewed targets for this workout. The saved routine was not changed.'),
                    w.freestyleProgression.decisions.map(d=>h('div',{key:d.slotId,'data-history-progression-slot':d.slotId},
                        h('strong',null,exerciseName(d.exerciseId)),
                        h('p',null,d.previous.load+' '+d.unit+' × '+d.previous.reps+' → '+d.next.load+' '+d.unit+' × '+d.next.reps+' · '+d.sets+' sets'),
                        h('p',null,d.reason),d.sourceCompletedAt&&h('p',null,'Source session: '+date(d.sourceCompletedAt))))),
                h(StraightSetFeedback,{reports:w.straightSetReports,busy:busy||locked,onOpen:history.activeWorkout?null:slot=>onNotes(w.workoutId,null,slot)}),
                action('Notes and feedback',()=>onNotes(w.workoutId),busy||locked),
                !history.activeWorkout&&!review&&h(ReceiptRepairPanel,{key:'repair:'+w.workoutId+':'+history.workspaceRevision,workoutId:w.workoutId,result:receiptRepair,busy,locked,onReview:()=>onCheckReceipts(w.workoutId),onAccept:onApplyReceipts,onCancel:onCancelReceipts}),
                !locked&&!history.activeWorkout&&h(WorkoutHistoryExport,{key:'export:'+w.workoutId+':'+history.workspaceRevision,workout:w,revision:history.workspaceRevision,busy}),
                !locked&&!history.activeWorkout&&h(WorkoutRecapImage,{key:'recap:'+w.workoutId+':'+history.workspaceRevision,workout:w,busy}),
                applied.exerciseId&&w.rows.some(isMatchingRow)&&h('div',{className:'wpb-rewrite-history-match-summary','data-history-matching-summary':true},
                    h('p',{className:'wpb-rewrite-support'},'Recorded sets for the selected exercise. Select a set for its original workout details.'),
                    w.rows.filter(isMatchingRow).map(row=>h(UiAction,{key:row.id,variant:'tonal',className:'wpb-rewrite-history-set-summary',
                        disabled:busy||locked,onClick:showMatchingRows,'data-history-inspect-row':row.id,
                        'aria-label':'Inspect '+(w.customExerciseNames?.[row.identity.slotId]??exerciseName(row.identity.exerciseId))+' · '+historyPosition(row)+' · '+historyTarget(row,row.actual)},
                        h('span',{className:'wpb-rewrite-history-set-position'},typeof historyPosition(row)==='number'?'Set '+historyPosition(row):historyPosition(row)),
                        h('span',{className:'wpb-rewrite-history-set-values'},h('strong',{'data-history-summary-actual':true},historyTarget(row,row.actual)),
                            target(row.actual)!==target(row.issuedTarget)&&h('small',{'data-history-summary-issued':true},'Issued: '+historyTarget(row,row.issuedTarget))))),
                    action('Show matching sets ('+w.rows.filter(isMatchingRow).length+')',showMatchingRows,busy||locked,'text',{'data-history-show-matches':w.rows.filter(isMatchingRow).length})),
                h('details',{'data-history-recorded-rows':true},h(UiSummary,{variant:'disclosure'},'View '+w.rows.length+' recorded rows'),
                    w.rows.map(row=>h('div',{key:row.id,'data-history-row':row.id,'data-history-row-status':row.status,...(isMatchingRow(row)?{'data-history-matching-row':row.id}:{})},
                        h('h4',isMatchingRow(row)?{tabIndex:-1}:null,(w.customExerciseNames?.[row.identity.slotId]??exerciseName(row.identity.exerciseId))+' · '+historyPosition(row)),
                        isMatchingRow(row)&&h('p',{className:'wpb-rewrite-support'},'Matches selected exercise'),
                        row.manualSupplementalSet&&h('p',{className:'wpb-rewrite-support','data-history-extra-work':'supplemental'},'Extra working set · not part of prescribed progression.'),
                        row.manualAmplifier&&h('p',{className:'wpb-rewrite-support','data-history-extra-work':'amplifier'},'Manual amplifier · separate from ordinary working sets.'),
                        row.kind==='extension'&&row.issuedTarget&&h('p',{className:'wpb-rewrite-support','data-history-extension-protocol':row.techniqueType},
                            [row.issuedTarget.rangeOfMotion==='lengthened_partial'?'Lengthened partial range':row.issuedTarget.rangeOfMotion==='full'?'Full range of motion':null,
                                Array.isArray(row.issuedTarget.repRange)&&row.issuedTarget.repRange.length===2?'Target: '+row.issuedTarget.repRange.join('–')+' reps':null,
                                row.restBeforeSeconds===0?'No prescribed rest':Number.isSafeInteger(row.restBeforeSeconds)&&row.restBeforeSeconds>0?row.restBeforeSeconds+'s prescribed rest':null].filter(Boolean).join(' · ')),
                        row.kind==='extension'&&row.status==='skipped'&&row.stopReason&&h('p',{className:'wpb-rewrite-support','data-history-extension-stop':row.stopReason},
                            row.stopReason==='ATHLETE_STOP'?'You stopped the optional extension. No set was logged.':
                                row.stopReason==='TECHNIQUE_STOP'?'Not performed after a stop condition in the previous stage.':
                                    'Recorded stop: '+label(row.stopReason)),
                        row.kind==='extension'&&row.status==='performed'&&row.actual&&
                            ['pain','techniqueBreakdown','interrupted','nonComparable'].some(k=>row.actual[k]===true)&&
                            h('p',{className:'wpb-rewrite-support','data-history-extension-feedback':true},
                                'Recorded feedback: '+[['pain','Pain'],['techniqueBreakdown','Technique breakdown'],['interrupted','Interrupted'],['nonComparable','Not comparable']].filter(([k])=>row.actual[k]===true).map(([,name])=>name).join(' · ')),
                        equipmentContext(w,row),
                        h('p',{'data-history-issued':true},'Issued: '+historyTarget(row,row.issuedTarget)),
                        h('p',{'data-history-actual':true},row.status==='performed'?'Actual: '+historyTarget(row,row.actual):row.omissionReason==='TIME_LIMIT'?'Omitted for time · no set logged':label(row.status)),
                        !history.activeWorkout&&row.status==='performed'&&row.actual&&w.rows.some(r=>r.identity.slotId===row.identity.slotId&&(r.manualSupplementalSet||r.manualAmplifier))&&h('p',{className:'wpb-rewrite-support'},'This exercise contains reviewed extra work; its linked actuals require reconciliation before correction.'),
                        row.kind==='working'&&w.straightSetReports?.some(report=>report.slotId===row.identity.slotId)?
                            h('p',{className:'wpb-rewrite-support'},'This set is part of your straight-set review and is locked.'):
                        !history.activeWorkout&&row.status==='performed'&&row.actual&&!w.rows.some(r=>r.identity.slotId===row.identity.slotId&&(r.manualSupplementalSet||r.manualAmplifier))&&h('details',null,
                            h(UiSummary,{variant:'inline-disclosure'},'Correct actual performance'),
                            h(HistoryActualEditor,{key:JSON.stringify(row.actual),row,busy:busy||locked,
                                onReview:actual=>onReview(w,row,actual)}))))))),
            history.activeWorkout&&h('p',null,'Finish your active workout before correcting completed training.'),
            review&&h(UiReviewBody,{'data-history-correction-review':true},
                h('h3',null,'Review historical correction'),
                h('p',null,'Before: '+target(review.proposal.request.event.before)),
                h('p',null,'After: '+target(review.proposal.request.event.actual)),
                h('p',null,'Issued targets and other completed workouts stay unchanged. Records and future progression evidence are recalculated.'),
                h('p',null,review.proposal.correction.affectedLaterWorkouts.length+' later comparable workouts reviewed.'),
                action('Apply reviewed correction',onAccept,busy,'primary'),
                action('Cancel correction',onCancel,busy)),
            pager(history.offset,history.hasMore,
                ()=>onPage(history.offset+history.limit,history.archive.offset,applied),
                ()=>onPage(Math.max(0,history.offset-history.limit),history.archive.offset,applied)))),
        section('Original training archive',h('div',null,
            h('p',null,history.archive.total+' of '+(history.archive.allTotal??history.archive.total)+' original records. These are preserved as reference-only, not verified replacement-engine workouts or new PR evidence.'),
            history.archive.coverage&&h('details',{'data-archive-source-coverage':true},
                h(UiSummary,{variant:'disclosure'},'Original archive source coverage'),
                h('p',{className:'wpb-rewrite-support'},'Counts describe the entire original archive, not verified performance or only the filtered page. Missing or unusable references are included in the unknown-source coverage where applicable.'),
                h('dl',{className:'wpb-rewrite-review-metrics'},[
                    ['savedSource','Records linked to a saved source'],
                    ['deletedOrUnknownSource','Deleted or unknown source'],
                    ['ambiguousSource','Ambiguous source'],
                    ['withoutUsableProgramId','No usable original program reference']
                ].map(([key,title])=>h('div',{key,'data-archive-coverage-kind':key,'data-archive-coverage-count':history.archive.coverage[key]},
                    h('dt',null,title),h('dd',null,history.archive.coverage[key]))))),
            (history.archive.programs??[]).length>0&&h('label',null,'Original program reference',h(UiField,{as:'select',value:archiveProgramId,disabled:busy||locked,'data-archive-program-filter':true,
                onChange:e=>onPage(history.offset,0,applied,e.target.value)},
                h('option',{value:''},'All original records'),
                history.archive.programs.map(p=>h('option',{key:p.id,value:p.id},p.name+(p.name!==p.id?' · '+p.id:'')+' ('+p.count+')')))),
            h('p',{'data-archive-match-count':history.archive.total,className:'wpb-rewrite-support'},
                'Original record numbers remain unchanged. Missing program references are included in All original records.'),
            history.archive.total===0&&h('p',null,'No original records match this selection.'),
            history.archive.completedCycles?.length>0&&h('div',{'data-completed-cycle-archive':true},
                h('h3',null,'Completed cycles'),
                h('p',null,'These inactive cycles are retained without adding them to your active training library. Their original plans and history are included in encrypted workspace backups under Data. They cannot issue new workouts.'),
                history.archive.completedCycles.map(c=>h(UiCard,{key:c.id,'data-archived-cycle-id':c.id,className:'wpb-rewrite-card'},
                    h('h4',null,c.name),h('p',null,c.blocks.length+' saved blocks · '+c.historyRows+' original workout records'),
                    h('details',null,h('summary',null,'Saved blocks'),h('ul',null,c.blocks.map(b=>h('li',{key:b.id},b.name))))))),
            history.archive.inactiveCycles?.length>0&&h('div',{'data-inactive-cycle-archive':true},
                h('h3',null,'Inactive saved cycles'),
                h('p',null,'Original incompatible plans are retained in your encrypted backups. They are not executable training plans.'),
                history.archive.inactiveCycles.map(c=>h(UiCard,{key:c.id,'data-inactive-archived-cycle-id':c.id,className:'wpb-rewrite-card'},
                    h('h4',null,c.name),h('p',null,c.blocks.length+' block references · '+c.historyRows+' original workout records'),
                    h('details',null,h('summary',null,'Saved block references'),h('ul',null,c.blocks.map(b=>h('li',{key:b.id},b.name))))))),
            history.archive.drafts?.length>0&&h('div',{'data-saved-draft-archive':true},h('h3',null,'Original unsaved drafts'),
                history.archive.drafts.map(d=>h(UiCard,{key:d.id,className:'wpb-rewrite-card'},h('h4',null,d.name),
                    h('details',null,h('summary',null,'Original draft details'),h('pre',{style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},JSON.stringify(d.draft,null,2)))))),
            history.archive.records.map(({ordinal,record})=>h(UiCard,{key:ordinal,'data-archived-history-ordinal':ordinal,className:'wpb-rewrite-card'},
                h('h3',null,'Original record '+(ordinal+1)),
                h('p',null,date(record?.date)),
                h('p',{className:'wpb-rewrite-support'},'Original program reference: '+(typeof record?.programId==='string'&&record.programId?record.programId:'Not recorded')),
                h('details',null,h('summary',null,'Original record details'),h('pre',{style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},JSON.stringify(record,null,2))))),
            pager(history.archive.offset,history.archive.hasMore,
                ()=>onPage(history.offset,history.archive.offset+history.limit,applied),
                ()=>onPage(history.offset,Math.max(0,history.archive.offset-history.limit),applied)))));
}
// A compact, single-owner cycle list. Counts describe the saved week statuses,
// never estimated fatigue, observed volume, or a proposed prescription.
function CycleBlockList({blocks,currentWeekId,busy,onOpen}){
    return h('div',{className:'wpb-rewrite-cycle-list','data-program-cycle-list':true},
        blocks.map((b,index)=>{
            const completed=b.weeks.filter(w=>w.status==='completed').length;
            const current=b.weeks.find(w=>w.id===currentWeekId);
            const status=completed===b.weeks.length?'Completed':current?'Current block':completed?'In progress':'Upcoming';
            const destination=current??b.weeks.find(w=>w.status!=='completed')??b.weeks[0];
            return h('div',{key:b.id,className:'wpb-rewrite-cycle-row','data-program-block':b.id,'data-current-block':!!current},
                h('span',{className:'wpb-rewrite-cycle-index','aria-hidden':true},index+1),
                h('div',{className:'wpb-rewrite-cycle-copy'},
                    h('div',{className:'wpb-rewrite-cycle-title'},h('h3',null,phaseTitle(b.phase)),h(UiTag,null,status)),
                    h('div',{className:'wpb-rewrite-cycle-meta'},
                        h('span',null,'Weeks '+b.weeks[0].absoluteWeek+'–'+b.weeks.at(-1).absoluteWeek),
                        h('strong',null,completed+' of '+b.weeks.length+' complete')),
                    h('progress',{value:completed,max:b.weeks.length,'aria-label':phaseTitle(b.phase)+' completed weeks'}),
                    h('p',{className:'wpb-rewrite-support'},phasePurpose(b.phase)),
                    action('View '+phaseTitle(b.phase)+' block',()=>onOpen(destination.id),busy,current?'primary':'text',
                        {'aria-label':'View '+phaseTitle(b.phase)+' block '+(index+1)})));
        }));
}
// A read-first workspace. A completed schedule is not proof of comparable
// training evidence; only the controller's revision-bound comparison can
// supply observed volume. No adaptation or prescription is computed here.
// Historical blocks are immutable completed weeks in the existing plan
// read model. Their inspector never makes them a current editable week.
function LibraryPlanPreview({preview,busy,onClose}){
    const {plan,nextSession}=preview;
    const historical=(plan.archivedBlocks??[]).flatMap(b=>b.weeks);
    const weeks=[...historical,...plan.weeks];
    const [weekId,setWeekId]=useState(nextSession?.weekId??plan.weeks[0]?.id??weeks[0]?.id);
    const week=weeks.find(w=>w.id===weekId);
    const [volumeOpen,setVolumeOpen]=useState(false);
    const volume=useMemo(()=>volumeOpen&&week?projectOriginalWeekVolume(week,planCustomCatalog(plan,EXERCISES)):null,[volumeOpen,week,plan]);
    return h('div',{'data-library-preview':plan.id,'data-library-preview-revision':preview.workspaceRevision},
        h('h3',null,plan.preferences?.name??plan.name??plan.id),
        h('p',{className:'wpb-rewrite-support'},'Preview this program without switching or changing your current training.'),
        nextSession&&h('p',{'data-library-next-week':nextSession.weekId,'data-library-next-day':nextSession.session.dayId},'Next planned workout: Week '+nextSession.absoluteWeek+' · '+sessionName(nextSession.session)),
        !nextSession&&h('p',null,'No next workout in the saved schedule.'),
        h('label',null,'Preview training week',h(UiField,{as:'select',value:weekId??'',disabled:busy,'data-library-preview-week':true,onChange:e=>{setWeekId(e.target.value);setVolumeOpen(false);}},
            weeks.map(w=>h('option',{key:w.id,value:w.id},'Week '+w.absoluteWeek+' · '+phaseTitle(w.phase)+(historical.includes(w)?' · Archived':' · '+label(w.status)))))),
        week&&h('div',{'data-library-preview-roster':week.id},
            h('p',null,week.audit?.status==='pass'?week.audit.workingSets+' planned working sets':'Planned sets not available'),
            h(ReviewedWeekRoster,{key:week.id,week,plan}),
            h('div',{'data-library-preview-volume':week.id,'data-library-volume-status':volume?.status??'not_reviewed'},
                h(OriginalPlanVolumeCard,{key:week.id,model:volume,week:week.absoluteWeek,open:volumeOpen,onToggle:()=>setVolumeOpen(open=>!open),label}))),
        action('Close program preview',onClose,busy,'text'));
}
function ArchivedBlockInspector({block,plan}){
    const [weekId,setWeekId]=useState(block.weeks[0]?.id);
    const week=block.weeks.find(w=>w.id===weekId)??block.weeks[0];
    return h('details',{'data-archived-cycle-block':block.blockId},
        h('summary',null,phaseTitle(block.weeks[0].phase)+' · Weeks '+block.weeks[0].absoluteWeek+'–'+block.weeks.at(-1).absoluteWeek),
        h('p',{className:'wpb-rewrite-support'},'Completed block · original planned workouts, not logged sets.'),
        h('label',null,'Historical week',h(UiField,{as:'select',value:week.id,onChange:e=>setWeekId(e.target.value),'data-archived-cycle-week':true},
            block.weeks.map(w=>h('option',{key:w.id,value:w.id},'Week '+w.absoluteWeek)))),
        h('div',{'data-archived-week-inspector':week.id},
            h('p',null,week.audit?.status==='pass'?week.audit.workingSets+' planned working sets':'Planned sets not available'),
            h(ReviewedWeekRoster,{week,plan})));
}
function ScopedBlockComparison({plan,currentBlockId,blocks,busy,comparison,onCompare,onClear,children}){
    const archived=(plan.archivedBlocks??[]).map(b=>({id:b.blockId,phase:b.weeks[0].phase,weeks:b.weeks,archived:true}));
    const all=[...archived,...blocks];
    const defaults=()=>{const ids=blocks.slice(-8).map(b=>b.id);return currentBlockId&&!ids.includes(currentBlockId)?[currentBlockId,...ids.slice(-7)]:ids;};
    const [selected,setSelected]=useState(defaults);
    const ids=all.filter(b=>selected.includes(b.id)).map(b=>b.id);
    const scopeMatches=comparison&&comparison.blocks.length===ids.length&&comparison.blocks.every(b=>ids.includes(b.blockId));
    const change=id=>{setSelected(old=>old.includes(id)?old.filter(x=>x!==id):old.length<8?[...old,id]:old);onClear();};
    return h('div',{'data-block-comparison-scope':true},
        h('details',null,h('summary',null,'Choose blocks to compare ('+ids.length+' selected)'),
            h('p',{className:'wpb-rewrite-support'},'Select up to eight blocks, including completed archived blocks. Comparisons do not change training.'),
            h('div',{className:'wpb-rewrite-permission-grid'},all.map(b=>h('label',{key:b.id},
                h('input',{type:'checkbox',checked:ids.includes(b.id),disabled:busy||(!ids.includes(b.id)&&ids.length>=8),
                    'data-compare-block-id':b.id,onChange:()=>change(b.id)}),
                phaseTitle(b.phase)+' · Weeks '+b.weeks[0].absoluteWeek+'–'+b.weeks.at(-1).absoluteWeek+(b.archived?' · Archived':b.id===currentBlockId?' · Current':'')))),
            action('Reset block selection',()=>{setSelected(defaults());onClear();},busy,'text')),
        action('Compare training blocks',()=>onCompare(ids),busy||!ids.length,'primary'),
        scopeMatches&&h('p',{'data-compared-scope':true,role:'status'},'Reviewed '+ids.length+' selected '+(ids.length===1?'block':'blocks')+'.'),
        scopeMatches&&children);
}
// Shared audit row: the exact before/after value is distinct from supporting
// capacity or range information. This is presentation, never a dose calculation.
function CoachAuditRow({as='div',title,value,detail,...props}){
    return h(as,{...props,className:'wpb-rewrite-coach-audit-row'},
        h('strong',{className:'wpb-rewrite-coach-audit-name'},title),
        h('span',{className:'wpb-rewrite-coach-audit-value'},' '+value),
        detail&&h('span',{className:'wpb-rewrite-coach-audit-detail'},' '+detail));
}
function CoachWorkspaceOverview({view,comparison,busy,onCompare,onPlan,onProgram,onWorkout}){
    const plan=view.plan,mode=view.mode,next=view.nextSession,active=view.activeWorkout;
    const week=plan.weeks.find(w=>w.id===(active?.issuance?.weekId??next?.weekId))??plan.weeks.at(-1);
    const blockWeeks=plan.weeks.filter(w=>w.blockId===week?.blockId);
    const completed=blockWeeks.filter(w=>w.status==='completed').length;
    const boundary=plan.weeks.every(w=>w.status==='completed');
    const evidence=comparison?.blocks.find(b=>b.blockId===week?.blockId);
    return h(UiCard,{as:'section',className:'wpb-rewrite-card','data-coach-workspace':mode.preset,'data-coach-evidence':evidence?'reviewed':'not_reviewed'},
        h('div',{className:'wpb-rewrite-setting-summary'},h('h2',null,mode.presetTitle),mode.customized&&h(UiTag,null,'Custom permissions')),
        h('p',{className:'wpb-rewrite-support'},mode.preset==='auto_coach'?'Your training adapts to your progress, with your approval.':'Stay in control of how your training changes.'),
        h('div',{className:'wpb-coach-current-phase'},
            h('h3',null,phaseTitle(week?.phase)),
            h('p',null,week?'Week '+week.absoluteWeek+' · '+completed+' of '+blockWeeks.length+' block weeks completed':'No training week yet'),
            week&&h('progress',{className:'wpb-rewrite-coach-progress',value:completed,max:Math.max(1,blockWeeks.length),'aria-label':'Completed block weeks','data-coach-block-progress':true})),
        h('div',{className:'wpb-rewrite-coach-next','data-coach-next-action':active?'resume':boundary?'boundary':'plan'},
            h(UiSectionTitle,{as:'h3'},boundary&&!active?'Block status':'Next action'),
            plan.futureBlockIntent&&h('p',{'data-coach-future-draft-status':boundary?'boundary':'waiting'},boundary&&!active?'Saved future preferences are ready for a separate training review above.':'Saved future preferences will be reviewed after the current block. They are not active.'),
            h('p',null,active?'Resume the active workout before reviewing future programming.':boundary?'Your next block review is available above.':next?'Continue '+sessionName(next.session)+' in week '+next.absoluteWeek+'.':'Review your training schedule.'),
            active?action('Resume workout',onWorkout,busy,'primary'):!boundary&&action('View training plan',onPlan,busy,'primary')),
        h('div',{className:'wpb-rewrite-coach-summary','data-coach-summary':true},
            h('p',null,mode.coaching.reason==='NO_REVIEWED_ASSESSMENT'?
                (boundary?'Ready to review the next block.':'Coach will review your progress when this block ends.'):
                'Coaching: '+label(mode.coaching.state)),
            h('p',{className:'wpb-rewrite-support'},mode.permissions.filter(p=>p.enabled).length+' of '+mode.permissions.length+' coaching permissions enabled. Review required before changes.')),
        h(UiSectionTitle,{as:'h3',className:'wpb-coach-evidence-heading'},'Training evidence'),
        h('div',{className:'wpb-coach-evidence-content','data-coach-evidence-content':evidence?'reviewed':'pending'},
            h('dl',{className:'wpb-coach-planned-dose'},
                h('div',null,h('dt',null,'Planned working sets this week'),h('dd',null,week?.audit?.status==='pass'?week.audit.workingSets:'Not verified'))),
            evidence?h('div',{className:'wpb-coach-recorded-dose','data-coach-recorded-dose':true},
                h('h4',null,'Completed training'),
                h('dl',{className:'wpb-rewrite-review-metrics wpb-coach-evidence-metrics'},
                    h('div',null,h('dt',null,'Average sets per completed week'),h('dd',null,evidence.observedAverageWorkingSets??'Not enough data')),
                    h('div',null,h('dt',null,'Completed weeks with training records'),h('dd',null,evidence.completedObservedWeeks))),
                h('p',{className:'wpb-rewrite-support'},'Based on completed training weeks only.')):
                h('p',{className:'wpb-rewrite-support','data-coach-evidence-pending':true},'Review your training records to see how much work you have completed.')),
        h('div',{className:'wpb-coach-evidence-actions'},
            action('Review training evidence',()=>onCompare(week?.blockId?[week.blockId]:undefined),busy||!week,'tonal'),
            action('Program management',onProgram,busy,'text')));
}
// Read-only athlete intent. Renewal consumes the verified saved recipe;
// generic editing would require a separate reviewed recipe migration.
function CoachPreferenceSummary({plan,coaching=true}){
    const p=plan.preferences??{},focus=Array.isArray(p.focus)?p.focus:
        Object.entries(p.musclePriorities??{}).filter(([,value])=>['high','specialization','primary'].includes(value)).map(([id])=>id);
    const fields=[
        ['Goal',typeof p.goal==='string'?label(p.goal):null],
        ['Split',typeof p.split==='string'?publicSplitName(p.split):null],
        ['Days per week',Number.isInteger(p.days)?p.days:null],
        ['Session time limit',Number.isFinite(p.minutes)?p.minutes+' min':null],
        ['Volume approach',typeof p.volumeApproach==='string'?label(p.volumeApproach):null],
        ['Barbell exercises per day',Number.isInteger(p.barbellCap)?String(p.barbellCap):null],
        ['Maximum exercises per workout',Number.isInteger(p.maxVisits)?String(p.maxVisits):null],
        ['Allow supersets',typeof p.allowSupersets==='boolean'?(p.allowSupersets?'Yes':'No'):null],
        ['Allow triceps on lower days',typeof p.allowTricepsOnLower==='boolean'?(p.allowTricepsOnLower?'Yes':'No'):null],
        ['Automatic pairing',typeof p.automaticPairing==='string'?label(p.automaticPairing):null],
        ['Allow bodyweight exercises',typeof p.allowBodyweight==='boolean'?(p.allowBodyweight?'Yes':'No'):null],
        ['Excluded exercises',Array.isArray(p.excludedExerciseIds)?(p.excludedExerciseIds.length?p.excludedExerciseIds.map(exerciseName).join(', '):'None'):null],
        ['Muscle focus',focus.length?focus.map(label).join(', '):null],
        ['Equipment',Array.isArray(p.equipment)&&p.equipment.length?p.equipment.map(label).join(', '):null]
    ];
    return h('div',{'data-coach-preference-summary':true},
        h('p',{className:'wpb-rewrite-support'},'Your saved training preferences. Changing them will not alter workouts you have started or completed.'),
        h('dl',{className:'wpb-rewrite-review-metrics'},fields.map(([name,value])=>h('div',{key:name},
            h('dt',null,name),h('dd',null,value??'Not recorded')))),
        plan.legacyContinuousRehearsal&&!plan.legacyQueuedRenewal&&h('p',null,'A saved next-round configuration requires a separate review at the completed boundary.'),
        h('p',{className:'wpb-rewrite-support'},(coaching?'Coaching permissions can be reviewed below. ':'')+'Future training limits and equipment eligibility can be reviewed in Coach. Eligible continuous programs can also review their split, frequency, muscle priorities, required lifts and phase strategy. Other programming changes require a separate review.'));
}
const futureFieldLabel={minutes:'Maximum minutes per workout',barbellCap:'Maximum barbell exercises per day',maxVisits:'Maximum exercises per workout',allowBodyweight:'Allow bodyweight exercises',excludedExerciseIds:'Excluded exercises',equipment:'Available training equipment',allowSupersets:'Allow supersets'};
const futureValueText=(v,k)=>typeof v==='boolean'?(v?'Allowed':'Not allowed'):Array.isArray(v)?(v.length?v.map(k==='equipment'?label:exerciseName).join(', '):'None'):String(v);
function FutureIntentEditor({plan,busy,onReview}){
    const draft=plan.futureBlockIntent,recipe=plan.constructionRecipe;
    const [minutes,setMinutes]=useState(String(draft?.proposed.minutes??''));
    const [barbellCap,setBarbellCap]=useState(String(draft?.proposed.barbellCap??''));
    const [maxVisits,setMaxVisits]=useState(String(draft?.proposed.maxVisits??''));
    const [bodyweight,setBodyweight]=useState(draft?.proposed.allowBodyweight===undefined?'':String(draft.proposed.allowBodyweight));
    const [supersets,setSupersets]=useState(draft?.proposed.allowSupersets===undefined?'':String(draft.proposed.allowSupersets));
    const [editExclusions,setEditExclusions]=useState(Array.isArray(draft?.proposed.excludedExerciseIds));
    const [exclusions,setExclusions]=useState(()=>[...(draft?.proposed.excludedExerciseIds??recipe?.input?.excludedExerciseIds??[])]);
    const [editEquipment,setEditEquipment]=useState(Array.isArray(draft?.proposed.equipment));
    const initialEquipment=draft?.proposed.equipment??recipe?.input?.equipment??[];
    const [equipment,setEquipment]=useState(()=>[...initialEquipment]);
    const [query,setQuery]=useState('');
    const fields=[['minutes',minutes,setMinutes,20,240],['barbellCap',barbellCap,setBarbellCap,0,12],['maxVisits',maxVisits,setMaxVisits,1,12]];
    const initialExclusions=draft?.proposed.excludedExerciseIds??recipe?.input?.excludedExerciseIds??[];
    const recordedDay=k=>{const input=recipe?.input;
        const days=recipe?.kind==='automatic'?(input?.phases?.some(p=>p.days!==undefined)?[]:input?.days??[]):input?.phases?.flatMap(p=>p.days??[])??[];
        const vals=days.map(d=>k==='minutes'?d.maximumSeconds/60:k==='barbellCap'?d.maxBarbellVisits:d.maxVisits);
        return vals.length&&vals.every(v=>Number.isInteger(v)&&v===vals[0])?vals[0]:undefined;};
    const recorded=k=>draft?.before?.[k]??plan.preferences?.[k]??(k==='allowSupersets'&&recipe?.input?recipe.input.allowSupersets===true:['allowBodyweight','excludedExerciseIds','equipment'].includes(k)?recipe?.input?.[k]:recordedDay(k));
    const localChanged=minutes!==String(draft?.proposed.minutes??'')||barbellCap!==String(draft?.proposed.barbellCap??'')||maxVisits!==String(draft?.proposed.maxVisits??'')||
        bodyweight!==(draft?.proposed.allowBodyweight===undefined?'':String(draft.proposed.allowBodyweight))||
        supersets!==(draft?.proposed.allowSupersets===undefined?'':String(draft.proposed.allowSupersets))||
        editExclusions!==Array.isArray(draft?.proposed.excludedExerciseIds)||JSON.stringify(exclusions)!==JSON.stringify(initialExclusions)||
        editEquipment!==Array.isArray(draft?.proposed.equipment)||JSON.stringify(equipment)!==JSON.stringify(initialEquipment);
    const resetLocal=()=>{setMinutes(String(draft?.proposed.minutes??''));setBarbellCap(String(draft?.proposed.barbellCap??''));setMaxVisits(String(draft?.proposed.maxVisits??''));
        setBodyweight(draft?.proposed.allowBodyweight===undefined?'':String(draft.proposed.allowBodyweight));setSupersets(draft?.proposed.allowSupersets===undefined?'':String(draft.proposed.allowSupersets));
        setEditExclusions(Array.isArray(draft?.proposed.excludedExerciseIds));setExclusions([...initialExclusions]);setEditEquipment(Array.isArray(draft?.proposed.equipment));setEquipment([...initialEquipment]);setQuery('');};
    const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches=query.trim().length>=2?EXERCISES.filter(e=>!exclusions.includes(e.id)&&terms.every(t=>(exerciseName(e.id)+' '+e.id).toLowerCase().includes(t))):[];
    const supplied=fields.filter(([,value])=>value!=='');
    const valid=(supplied.length>0||bodyweight!==''||supersets!==''||editExclusions||editEquipment)&&(!editEquipment||equipment.length>0)&&supplied.every(([,value,,min,max])=>Number.isInteger(Number(value))&&Number(value)>=min&&Number(value)<=max);
    const legacyBlocked=plan.legacyContinuousRehearsal&&!plan.legacyQueuedRenewal;
    const localProposed={...Object.fromEntries(supplied.map(([k,val])=>[k,Number(val)])),...(bodyweight!==''?{allowBodyweight:bodyweight==='true'}:{}),...(supersets!==''?{allowSupersets:supersets==='true'}:{}),...(editExclusions?{excludedExerciseIds:exclusions}:{}),...(editEquipment?{equipment:[...equipment].sort()}: {})};
    return h('div',{'data-future-intent-editor':true},
        h('p',null,'Save preferences for your next training block. Your current workouts stay the same. You will review any changes before they take effect.'),
        draft&&h('div',{'data-saved-future-intent':true},
            h('h3',null,'Saved draft — not active'),
            h('dl',{className:'wpb-rewrite-review-metrics'},Object.entries(draft.proposed).map(([k,n])=>h('div',{key:k},h('dt',null,futureFieldLabel[k]),h('dd',null,futureValueText(draft.before[k],k)+' → '+futureValueText(n,k))))),
            action('Review discarding draft',()=>onReview({kind:'future_intent',futureIntent:{action:'discard_draft'}}),busy,'tonal'),
            h('p',{className:'wpb-rewrite-support'},plan.weeks.every(w=>w.status==='completed')?'Review this saved draft in Next training block above.':'Finish the current block before reviewing these saved changes.')),
        legacyBlocked?h('p',null,'Review the saved legacy next round before changing its future intent.'):
        !recipe?h('p',null,'This program needs to be updated before you can edit these preferences.'):
        h('form',{onSubmit:e=>{e.preventDefault();if(valid)onReview({kind:'future_intent',futureIntent:{action:'save_draft',...localProposed}});}},
            h('dl',{className:'wpb-rewrite-review-metrics','data-future-recorded-values':true},Object.keys(futureFieldLabel).map(k=>h('div',{key:k},
                h('dt',null,futureFieldLabel[k]),h('dd',null,recorded(k)===undefined?'Not recorded':futureValueText(recorded(k),k))))),
            h('p',{className:'wpb-rewrite-support'},'Recorded preferences above are context only. The engine verifies exact uniform limits and roster compatibility during review.'),
            fields.map(([key,value,set,min,max])=>h('label',{key},futureFieldLabel[key],h(UiField,{type:'number',name:key,min,max,step:1,value,disabled:busy,onChange:e=>set(e.target.value)}))),
            h('label',null,'Future bodyweight eligibility',h(UiField,{as:'select',name:'futureBodyweight',value:bodyweight,disabled:busy,onChange:e=>setBodyweight(e.target.value)},
                h('option',{value:''},'Leave unchanged'),h('option',{value:'true'},'Allow bodyweight'),h('option',{value:'false'},'Do not allow bodyweight'))),
            h('label',null,'Future superset eligibility',h(UiField,{as:'select',name:'futureSupersets',value:supersets,disabled:busy,onChange:e=>setSupersets(e.target.value)},
                h('option',{value:''},'Leave unchanged'),h('option',{value:'true'},'Allow supersets'),h('option',{value:'false'},'Do not allow supersets'))),
            h('p',{className:'wpb-rewrite-support'},'This changes eligibility only; it does not add or remove exercise pairs. Sequential pairs can stay unchanged. Existing alternating supersets require a separate programming review.'),
            h('label',null,h(UiField,{type:'checkbox',name:'futureEditEquipment',checked:editEquipment,disabled:busy,onChange:e=>setEditEquipment(e.target.checked)}),'Review future equipment availability'),
            editEquipment&&h('div',{'data-future-equipment-editor':true},h('p',null,'Equipment availability changes apply to future programming only. This does not change your gym inventory, previous equipment bindings or logged loads.'),
                [...new Set([...BUILDER_EQUIPMENT,...initialEquipment])].map(id=>h('label',{key:id},h(UiField,{type:'checkbox',checked:equipment.includes(id),disabled:busy,'data-future-equipment':id,onChange:e=>setEquipment(old=>e.target.checked?[...old,id]:old.filter(x=>x!==id))}),label(id)))),
            h('label',null,h(UiField,{type:'checkbox',name:'futureEditExclusions',checked:editExclusions,disabled:busy,onChange:e=>setEditExclusions(e.target.checked)}),'Review future exercise exclusions'),
            editExclusions&&h('div',{'data-future-exclusion-editor':true},
                h('label',null,'Find an exercise',h(UiField,{type:'search',value:query,disabled:busy,onChange:e=>setQuery(e.target.value)})),
                query.trim().length>=2&&h('p',{role:'status',className:'wpb-rewrite-support'},matches.length?Math.min(8,matches.length)+' of '+matches.length+' matching available exercises':'No matching available exercises.'),
                matches.slice(0,8).map(e=>action('Exclude '+exerciseName(e.id),()=>{setExclusions(old=>[...old,e.id]);setQuery('');},busy,'tonal',{key:e.id})),
                exclusions.length?h('ul',null,exclusions.map(id=>h('li',{key:id},exerciseName(id),action('Remove exclusion',()=>setExclusions(old=>old.filter(x=>x!==id)),busy,'text',{'aria-label':'Remove exclusion: '+exerciseName(id)})))):h('p',null,'No exercises excluded.')),
            valid&&h('div',{'data-future-local-proposal':true},h('h3',null,'Proposed draft — not reviewed'),
                h('dl',{className:'wpb-rewrite-review-metrics'},Object.entries(localProposed).map(([k,n])=>h('div',{key:k},h('dt',null,futureFieldLabel[k]),
                    h('dd',null,(recorded(k)===undefined?'Not recorded':futureValueText(recorded(k),k))+' → '+futureValueText(n,k)))))),
            localChanged&&action('Reset unsaved future changes',resetLocal,busy,'text',{type:'button'}),
            h('p',{className:'wpb-rewrite-support'},'Leave a field blank to omit it from this replacement draft. Nonuniform limits require a separate review.'),
            action('Review future preferences',undefined,busy||!valid,'tonal',{type:'submit'})));
}
const topologyPriorityOptions=['maintenance','normal','high','specialization','primary'];
const topologyDefaultPriority=m=>['traps','forearms','adductors','abductors','neck','lower_back'].includes(m)?'maintenance':'normal';
function FutureTopologyEditor({plan,busy,onReview}){
    const p=plan.preferences,recipe=plan.constructionRecipe;
    const original={split:p.split,days:p.days,musclePriorities:p.musclePriorities??{}};
    const [split,setSplit]=useState(original.split??''),[days,setDays]=useState(original.days??0);
    const [priorities,setPriorities]=useState(()=>({...original.musclePriorities}));
    const anchors=p.anchors??[],originalDays=anchors.map(a=>a.dayId);
    const [anchorDays,setAnchorDays]=useState(originalDays);
    const [newAnchors,setNewAnchors]=useState([]);
    const editNewAnchor=(i,change)=>setNewAnchors(old=>old.map((a,j)=>i===j?{...a,...change}:a));
    const eligible=recipe?.kind==='automatic'&&recipe.input?.phases?.length===1&&
        recipe.input.phases[0].phase==='hypertrophy_accumulation'&&plan.calendar?.mode==='flexible'&&
        original.split!=='custom'&&!!BUILDER_SPLITS[original.split]?.includes(original.days)&&p.musclePriorities!==undefined;
    const completed=plan.weeks.every(w=>w.status==='completed'),choices=BUILDER_SPLITS[split]??[];
    const targetDays=builderDays(split,days),mappingRequired=anchors.length>0;
    const retainedAnchorKeys=anchors.map((a,i)=>anchorDays[i]+':'+a.exerciseId),allAnchorKeys=[...retainedAnchorKeys,...newAnchors.map(a=>a.dayId+':'+a.exerciseId)];
    const newAnchorsValid=!newAnchors.length||(anchors.length+newAnchors.length<=6&&[...anchors,...newAnchors].some(a=>a.role==='primary_strength')&&newAnchors.every(a=>a.exerciseId&&targetDays.some(d=>d.id===a.dayId)&&Number.isInteger(a.sets)&&a.sets>=2&&a.sets<=8)&&new Set(allAnchorKeys).size===allAnchorKeys.length);
    const mappingValid=anchorDays.length===anchors.length&&anchorDays.every(id=>targetDays.some(d=>d.id===id))&&newAnchorsValid;
    const changed=newAnchors.length>0||split!==original.split||days!==original.days||anchorDays.some((id,i)=>id!==originalDays[i])||BUILDER_MUSCLES.some(m=>(priorities[m]??topologyDefaultPriority(m))!==(original.musclePriorities[m]??topologyDefaultPriority(m)));
    const updateSplit=v=>{if(v!==split)setAnchorDays(anchors.map(()=>''));setSplit(v);const options=BUILDER_SPLITS[v]??[];if(!options.includes(days))setDays(options[0]??0);};
    return h('details',{'data-future-topology-editor':true},h('summary',null,'Split, frequency, muscle priorities and lifts'),
        h('p',null,'After finishing your current block, review changes to future workouts. Your completed workouts stay the same.'),
        !eligible?h('p',null,'Currently available for automatically generated single-phase hypertrophy programs with flexible scheduling. Other programs need a separate review.'):
        h('form',{onSubmit:e=>{e.preventDefault();if(completed&&changed&&choices.includes(days)&&mappingValid&&!busy)onReview({split,days,musclePriorities:priorities,...(mappingRequired?{anchorDayIds:anchorDays}:{}),...(newAnchors.length?{newAnchors}:{})});}},
            !completed&&h('p',null,'Finish your current block before changing the next one.'),
            h('label',null,'Future weekly split',h(UiField,{as:'select',name:'topologySplit',value:split,disabled:busy,onChange:e=>updateSplit(e.target.value)},
                Object.keys(BUILDER_SPLITS).filter(k=>k!=='custom').map(k=>h('option',{key:k,value:k},publicSplitName(k))))),
            h('label',null,'Future days per week',h(UiField,{as:'select',name:'topologyDays',value:String(days),disabled:busy,onChange:e=>{const n=Number(e.target.value);if(n!==days)setAnchorDays(anchors.map(()=>''));setDays(n);}},
                choices.map(n=>h('option',{key:n,value:String(n)},n)))),
            mappingRequired&&h('div',{'data-topology-anchor-mapping':true},h('h3',null,'Retain required lift exposures'),
                h('p',null,'Choose the future day for every authored exposure. Exercise, set count and role cannot change in this review.'),
                anchors.map((a,i)=>h('label',{key:i},exerciseName(a.exerciseId)+' · '+a.sets+' sets · '+label(a.role)+' (was '+label(a.dayId)+')',
                    h(UiField,{as:'select',name:'anchor-day-'+i,value:anchorDays[i]??'',disabled:busy,onChange:e=>setAnchorDays(old=>old.map((id,j)=>j===i?e.target.value:id))},
                        h('option',{value:''},'Choose training day'),targetDays.map(d=>h('option',{key:d.id,value:d.id},label(d.id)+' · '+label(d.intent))))))),
            anchors.length<6&&h('div',{'data-new-strength-exposures':true},h('h3',null,mappingRequired?'Additional strength lifts':'Optional strength lifts'),
                h('p',null,(mappingRequired?'Add a lift exposure without removing or reducing your existing required lifts. ':'')+'Add explicit future bench, incline or squat exposures. No deadlift is required. Complete the reviewed productive week before changing your phase strategy. If Coach recommends recovery or another block first, follow that review.'),
                newAnchors.map((a,i)=>h('div',{key:i,'data-new-strength-exposure':i},
                    h('label',null,'Lift',h(UiField,{as:'select',name:'new-lift-'+i,value:a.exerciseId,disabled:busy,onChange:e=>editNewAnchor(i,{exerciseId:e.target.value})},
                        h('option',{value:''},'Choose lift'),['barbell_bench','incline_db_press','incline_smith','back_squat'].filter(id=>!(p.excludedExerciseIds??[]).includes(id)).map(id=>h('option',{key:id,value:id},exerciseName(id))))),
                    h('label',null,'Training day',h(UiField,{as:'select',name:'new-lift-day-'+i,value:a.dayId,disabled:busy,onChange:e=>editNewAnchor(i,{dayId:e.target.value})},
                        h('option',{value:''},'Choose day'),targetDays.map(d=>h('option',{key:d.id,value:d.id},label(d.id)+' · '+label(d.intent))))),
                    h('label',null,'Exposure role',h(UiField,{as:'select',name:'new-lift-role-'+i,value:a.role,disabled:busy,onChange:e=>editNewAnchor(i,{role:e.target.value})},
                        h('option',{value:'primary_strength'},'Primary strength'),h('option',{value:'secondary_strength'},'Secondary strength'))),
                    h('label',null,'Working sets',h(UiField,{type:'number',min:2,max:8,step:1,name:'new-lift-sets-'+i,value:a.sets,disabled:busy,onChange:e=>editNewAnchor(i,{sets:Number(e.target.value)})})),
                    action('Remove lift',()=>setNewAnchors(old=>old.filter((_,j)=>j!==i)),busy,'text',{type:'button'}))),
                anchors.length+newAnchors.length<6&&action('Add strength lift',()=>setNewAnchors(old=>[...old,{dayId:'',exerciseId:'',sets:3,role:'primary_strength'}]),busy,'tonal',{type:'button'}),
                !newAnchorsValid&&h('p',null,'Choose a lift and day for each new exposure, 2–8 sets, no duplicate retained or new lift on the same day, and at least one primary lift overall.')),
            h('div',{className:'wpb-rewrite-field-grid'},BUILDER_MUSCLES.map(m=>h('label',{key:m},label(m)+' priority',
                h(UiField,{as:'select',name:'priority-'+m,value:priorities[m]??topologyDefaultPriority(m),disabled:busy,onChange:e=>setPriorities(old=>({...old,[m]:e.target.value}))},
                    topologyPriorityOptions.map(k=>h('option',{key:k,value:k},label(k))))))),
            changed&&h('div',{'data-topology-local-comparison':true},
                h('p',null,publicSplitName(original.split)+' · '+original.days+' days → '+publicSplitName(split)+' · '+days+' days'),
                BUILDER_MUSCLES.filter(m=>(priorities[m]??topologyDefaultPriority(m))!==(original.musclePriorities[m]??topologyDefaultPriority(m))).map(m=>
                    h('p',{key:m},label(m)+': '+label(original.musclePriorities[m]??topologyDefaultPriority(m))+' → '+label(priorities[m]??topologyDefaultPriority(m))))),
            changed&&action('Reset changes',()=>{setSplit(original.split);setDays(original.days);setPriorities({...original.musclePriorities});setAnchorDays(originalDays);setNewAnchors([]);},busy,'text',{type:'button'}),
            action('Review future programming',undefined,busy||!completed||!changed||!choices.includes(days)||!mappingValid,'tonal',{type:'submit'})));
}
function FuturePhaseStrategyEditor({plan,busy,onReview}){
    const current=plan.weeks.at(-1)?.phase,options=coachPhaseOptions().filter(o=>!plan.customCatalogSnapshots||o.goal==='hypertrophy'||
        o.goal==='powerbuilding'&&current==='hypertrophy_accumulation'&&(plan.weeks.at(-1).sessions.every(s=>!s.executionGroups?.length)||plan.weeks.at(-1).reviewedPairEdit===true));
    const original=plan.preferences.goal??'manual',saved=plan.preferences.phaseStrategy?.weeksByPhase??{};
    const [goal,setGoal]=useState(original),[weeks,setWeeks]=useState(()=>({...saved}));
    const choice=options.find(o=>o.goal===goal),valid=choice&&choice.phases.some(p=>p.phase===current)&&
        choice.phases.every(p=>Number.isInteger(weeks[p.phase])&&weeks[p.phase]>=p.minWeeks&&weeks[p.phase]<=p.maxWeeks);
    const changed=goal!==original||!!choice&&choice.phases.some(p=>weeks[p.phase]!==saved[p.phase]);
    const choose=v=>{const c=options.find(o=>o.goal===v);setGoal(v);setWeeks(Object.fromEntries((c?.phases??[]).map(p=>
        [p.phase,saved[p.phase]>=p.minWeeks&&saved[p.phase]<=p.maxWeeks?saved[p.phase]:p.minWeeks])));};
    const eligible=plan.constructionRecipe?.kind==='automatic';
    return h('details',{'data-phase-strategy-editor':true},h(UiSummary,{variant:'disclosure'},'Future phase strategy'),
        h('p',null,'Set the training goal and minimum productive block lengths. Current workouts are unchanged. Coach still requires completed comparable training, phase permission and readiness before proposing a new block.'),
        plan.customCatalogSnapshots&&h('p',null,'Personal programs can review a powerbuilding rotation, including eligible reviewed pairs. Use at least two peak weeks for comparable completed evidence.'),
        !eligible?h('p',null,'This option requires a compatible automatically generated program.'):
        h('form',{onSubmit:e=>{e.preventDefault();if(valid&&changed&&!busy)onReview({kind:'configure_phase_strategy',phaseStrategy:{goal,
            phases:choice.phases.map(p=>({phase:p.phase,weeks:weeks[p.phase]}))}});}},
            h('label',null,'Future training goal',h(UiField,{as:'select',name:'phaseStrategyGoal',value:goal,disabled:busy,onChange:e=>choose(e.target.value)},
                h('option',{value:'manual',disabled:true},'Custom / maintain structure'),
                options.filter(o=>o.phases.some(p=>p.phase===current)).map(o=>h('option',{key:o.goal,value:o.goal},label(o.goal))))),
            choice?.phases.map(p=>h('label',{key:p.phase},phaseTitle(p.phase)+' · minimum weeks',
                h(UiField,{as:'select',name:'phaseWeeks-'+p.phase,value:String(weeks[p.phase]??''),disabled:busy,onChange:e=>setWeeks(old=>({...old,[p.phase]:Number(e.target.value)}))},
                    Array.from({length:p.maxWeeks-p.minWeeks+1},(_,i)=>p.minWeeks+i).map(n=>h('option',{key:n,value:String(n)},n))))),
            changed&&action('Reset phase strategy',()=>{setGoal(original);setWeeks({...saved});},busy,'text',{type:'button'}),
            action('Review future phase strategy',undefined,busy||!valid||!changed,'tonal',{type:'submit'})));
}
function FutureTopologyConsent({review,busy,onApply}){
    const [accepted,setAccepted]=useState(false),[showAllDose,setShowAllDose]=useState(false);
    const t=review.proposal.transition,c=t.futureTopologyConsent;
    const changedDose=(c.directDose??[]).filter(d=>d.before!==d.after).length,unchangedDose=(c.directDose??[]).length-changedDose;
    return h('div',{'data-future-topology-consent':true},
        h('h3',null,'Approve reconstructed future training'),
        h('p',null,publicSplitName(c.before.split)+' · '+c.before.days+' days → '+publicSplitName(c.after.split)+' · '+c.after.days+' days'),
        BUILDER_MUSCLES.filter(m=>(c.before.musclePriorities[m]??topologyDefaultPriority(m))!==(c.after.musclePriorities[m]??topologyDefaultPriority(m))).map(m=>
            h('p',{key:m},label(m)+': '+label(c.before.musclePriorities[m]??topologyDefaultPriority(m))+' → '+label(c.after.musclePriorities[m]??topologyDefaultPriority(m)))),
        c.anchorChanges?.length>0&&h('div',{'data-reviewed-anchor-mapping':true},h('h4',null,'Retained lift exposures'),
            c.anchorChanges.map((a,i)=>h('p',{key:i},exerciseName(a.exerciseId)+' · '+a.sets+' sets · '+label(a.role)+' · '+label(a.fromDayId)+' → '+label(a.toDayId))),
            h('p',null,'Review starting weights for exercises moved to a different day. Your training history stays unchanged.')),
        c.newStrengthExposures?.length>0&&h('div',{'data-reviewed-new-strength-exposures':true},h('h4',null,'New strength lift sessions'),
            c.newStrengthExposures.map((a,i)=>h('p',{key:i,'data-reviewed-new-lift':a.exerciseId,'data-reviewed-day':a.dayId,'data-reviewed-sets':a.sets,'data-reviewed-role':a.role},exerciseName(a.exerciseId)+' · '+label(a.dayId)+' · '+a.sets+' sets · '+label(a.role))),
            h('p',null,'Review equipment and starting weights for new lifts. Your recorded workouts and previous targets stay unchanged.')),
        h('p',{'data-topology-working-sets':true},c.workingSets.before+' → '+c.workingSets.after+' working sets'),
        c.history&&h('p',{'data-topology-rolling-history':true},c.history.archivedWeeks+' archived weeks retained · '+c.history.activeWeeks+' active weeks · '+c.history.totalWeeks+' total weeks. Completed training stays unchanged.'),
        c.capacity?.length>0&&h('details',{open:true,'data-topology-capacity-review':true},h(UiSummary,{variant:'disclosure'},'Workout time and equipment'),
            c.capacity.map(d=>h(CoachAuditRow,{key:d.dayId,'data-topology-capacity':d.dayId,'data-seconds':d.seconds,'data-maximum-seconds':d.maximumSeconds,
                'data-visits':d.visits,'data-max-visits':d.maxVisits,'data-barbell-visits':d.barbellVisits,'data-max-barbell-visits':d.maxBarbellVisits,
                title:label(d.intent??d.dayId),value:'Estimated '+Math.ceil(d.seconds/60)+' of '+Math.floor(d.maximumSeconds/60)+' minutes',
                detail:d.visits+' of '+d.maxVisits+' exercises · '+d.barbellVisits+' of '+d.maxBarbellVisits+' barbell exercises'}))),
        c.directDose?.length>0&&h('details',{open:true,'data-topology-direct-dose-review':true},h(UiSummary,{variant:'disclosure'},'Direct muscle volume before and after'),
            h('p',null,'A split or priority change can redistribute sets even when total volume stays high. Review the exact changes before approving.'),
            h('p',{'data-topology-dose-summary':true},changedDose+' muscles change · '+unchangedDose+' unchanged'),
            unchangedDose>0&&action(showAllDose?'Show changed muscles only':'Show all muscles',()=>setShowAllDose(x=>!x),busy,'text',{'data-topology-dose-expand':true,'aria-expanded':showAllDose}),
            changedDose===0&&!showAllDose&&h('p',null,'Direct muscle volume is retained for every reviewed muscle.'),
            c.directDose.map(d=>h(CoachAuditRow,{key:d.id,'data-topology-direct-dose':d.id,'data-before':d.before,'data-after':d.after,'data-min':d.min,'data-max':d.max,
                hidden:!showAllDose&&d.before===d.after,style:!showAllDose&&d.before===d.after?{display:'none'}:undefined,
                title:label(d.id.slice(7).replaceAll('_',' ')),value:d.before/1000+' → '+d.after/1000+' direct sets',
                detail:'Reviewed range: '+d.min/1000+'–'+d.max/1000+' sets'}))),
        h('p',null,'Review exercises, estimated workout times and muscle volume above. Your completed workouts stay the same.'),
        h('label',null,h(UiField,{type:'checkbox',name:'futureTopologyConsent',checked:accepted,disabled:busy,onChange:e=>setAccepted(e.target.checked)}),'I approve these changes to my future workouts and training volume.'),
        action('Apply reviewed future programming',()=>onApply({futureTopologyConsentFingerprint:t.futureTopologyConsentFingerprint}),busy||!accepted,'primary'));
}
function FutureIntentConsent({review,busy,onApply}){
    const [accepted,setAccepted]=useState(false);
    const t=review.proposal.transition,consent=t.futureIntentConsent;
    return h('div',{'data-future-intent-consent':true},
        h('h3',null,'Approve future limits and actual training'),
        h('dl',{className:'wpb-rewrite-review-metrics'},Object.entries(consent.draft.proposed).map(([key,n])=>h('div',{key},h('dt',null,futureFieldLabel[key]),h('dd',null,futureValueText(consent.draft.before[key],key)+' → '+futureValueText(n,key))))),
        h('p',null,consent.workingSets+' working sets. Completed weeks are retained.'),
        h('p',{'data-future-dose-total':true},consent.previousWorkingSets+' → '+consent.workingSets+' weekly working sets'),
        h('details',{'data-future-direct-dose-review':true},h('summary',null,'Direct muscle volume'),
            h('ul',null,consent.directDose.map(t=>h('li',{key:t.id,'data-future-direct-dose':t.id,'data-previous-milli-sets':t.previous??'','data-proposed-milli-sets':t.actual},label(t.id.slice(7).replaceAll('_',' '))+': '+(t.previous===null?'Not recorded':t.previous/1000)+' → '+t.actual/1000+' direct sets')))),
        h('details',{open:true,'data-future-session-review':true},h(UiSummary,{variant:'disclosure'},'Reviewed workouts and time limits'),
            consent.sessions.map(s=>{const audit=consent.auditedDays.find(a=>a.dayId===s.dayId),limit=consent.limits.find(a=>a.dayId===s.dayId);return h('details',{key:s.dayId,'data-future-reviewed-day':s.dayId,'data-audited-seconds':audit.seconds,'data-maximum-seconds':limit.maximumSeconds,'data-visits':audit.visits,'data-max-visits':limit.maxVisits},
                h('summary',null,label(s.intent??s.dayId)+' · '+s.exercises.reduce((n,e)=>n+e.sets,0)+' working sets'),
                h('p',null,'Estimated '+Math.ceil(audit.seconds/60)+' of '+Math.floor(limit.maximumSeconds/60)+' minutes · '+audit.visits+' of '+limit.maxVisits+' exercises · '+audit.barbellVisits+' of '+limit.maxBarbellVisits+' barbell exercises'),
                h('ol',null,s.exercises.map(e=>h('li',{key:e.slotId,'data-future-reviewed-exercise':e.slotId,'data-exercise-id':e.exerciseId,'data-working-sets':e.sets,'data-rest-seconds':e.prescription.restSeconds,'data-rir':e.prescription.rir??''},exerciseName(e.exerciseId)+' · '+e.sets+' sets'+(Array.isArray(e.prescription.reps)?' × '+e.prescription.reps[0]+'–'+e.prescription.reps[1]+' reps':'')+(e.prescription.rir!==undefined?' · '+e.prescription.rir+' RIR':'')+' · '+e.prescription.restSeconds+' s rest'))));})),
        consent.pairedGroups?.length>0&&h('details',{open:true,'data-future-pair-review':true},h(UiSummary,{variant:'disclosure'},'Retained exercise pairs'),
            h('p',null,'The exact exercise order, sets and rest periods remain unchanged. Based on '+consent.pairedEvidenceWeekIds.length+' completed evidence weeks.'),
            consent.pairedGroups.map(g=>h('div',{key:g.dayId+':'+g.id,'data-future-pair':g.id,'data-pair-kind':g.kind,
                'data-pair-rounds':g.schedule?.rounds??0,'data-pair-transition':g.schedule?.transitionSeconds??0,'data-pair-wait':g.schedule?.waitSeconds??0},
                h('h4',null,label(g.dayId)+' · '+(g.kind==='ordered_sequence'?'Sequential pair':'Alternating superset')),
                h('p',null,g.kind==='ordered_sequence'?'Complete all sets of the first exercise before starting the second. Keep ordinary rest.':g.schedule.rounds+' rounds · '+g.schedule.transitionSeconds+' s transition · '+g.schedule.waitSeconds+' s between rounds'),
                h('ol',null,g.members.map(m=>h('li',{key:m.slotId,'data-future-pair-member':m.slotId,'data-working-sets':m.sets,'data-rest-seconds':m.restSeconds},exerciseName(m.exerciseId)+' · '+m.sets+' sets · '+m.restSeconds+' s prescribed rest')))))),
        h('label',null,h(UiField,{type:'checkbox',checked:accepted,disabled:busy,onChange:e=>setAccepted(e.target.checked)}),'I approve these future limits and the reviewed prescriptions.'),
        action('Apply reviewed future training',()=>onApply({futureIntentConsentFingerprint:t.futureIntentConsentFingerprint}),busy||!accepted,'primary'));
}
function CoachSettings({mode,busy,onReview}){
    const [preset,setPreset]=useState(mode.preset);
    const [permissions,setPermissions]=useState(()=>Object.fromEntries(mode.permissions.map(p=>[p.id,p.enabled])));
    const changes=mode.permissions.filter(p=>permissions[p.id]!==p.enabled);
    const changed=preset!==mode.preset||changes.length>0;
    const reset=()=>{setPreset(mode.preset);setPermissions(Object.fromEntries(mode.permissions.map(p=>[p.id,p.enabled])));};
    const choose=value=>{
        if(value===preset)return; // Re-selecting the same preset must not erase custom permissions.
        setPreset(value);
        const next=continuousPreset(value);
        if(next.status==='continuous_ready')setPermissions(next.configuration.permissions);
    };
    return h('form',{onSubmit:e=>{e.preventDefault();onReview({kind:'coaching',preset,permissions});}},
        h('p',{className:'wpb-rewrite-support'},'Control future coaching decisions. Existing prescribed weeks are not regenerated.'),
        h('div',{className:'wpb-rewrite-management-actions'},['guided','auto_coach'].map(p=>h('div',{key:p,className:'wpb-rewrite-management-option'},
            h(UiChoice,{selected:preset===p,disabled:busy,onClick:()=>choose(p)},label(p)),
            h('p',null,p==='guided'?'Keep future changes under your direction.':'Allow reviewed evidence-based adjustments.')))),
        h('div',{className:'wpb-rewrite-setting-summary'},h('strong',null,'Coaching permissions'),
            h('span',{'data-coach-permission-count':true},Object.values(permissions).filter(Boolean).length+' of '+mode.permissions.length+' enabled')),
        h('div',{className:'wpb-rewrite-permission-grid'},mode.permissions.map(p=>h('label',{key:p.id},h(UiField,{type:'checkbox',name:'coach-permission-'+p.id,checked:permissions[p.id],disabled:busy,
            onChange:e=>setPermissions(old=>({...old,[p.id]:e.target.checked}))}),p.label))),
        changed&&h('div',{'data-coach-permission-draft':true},
            h('p',null,'Unsaved changes'+(preset!==mode.preset?' · '+label(mode.preset)+' → '+label(preset):'')),
            h('ul',null,changes.map(p=>h('li',{key:p.id},p.label+' · '+(p.enabled?'Allowed':'Not allowed')+' → '+(permissions[p.id]?'Allowed':'Not allowed')))),
            action('Reset permission changes',reset,busy,'text')),
        action('Review coaching permissions',undefined,busy,'primary',{type:'submit'}));
}
function VolumeExperimentPanel({report,busy,onRead,onReview,onChange,onCancelCandidates,candidateReport,weekId,canExperiment,hasExperiment}){
    const [tolerated,setTolerated]=useState(false),[noDiscomfort,setNoDiscomfort]=useState(false);
    const [availableTime,setAvailableTime]=useState(false),[muscle,setMuscle]=useState('biceps');
    const [consent,setConsent]=useState(false);
    const outcome=report?.outcome;
    const measured=['matched_performance_improved','no_sustained_matched_improvement','mixed_or_declining_performance','protected_lift_tradeoff'].includes(outcome?.outcome);
    const inconclusive=['phase_changed','insufficient_comparable_followup','dose_changed','programming_changed'].includes(outcome?.outcome);
    const resolved=!!report?.decision||report?.reversalPendingOrRecorded===true;
    const reverse=canExperiment&&!resolved&&['no_sustained_matched_improvement','mixed_or_declining_performance','protected_lift_tradeoff'].includes(outcome?.outcome);
    const start=canExperiment&&(!hasExperiment||resolved);
    const currentCandidate=candidateReport?.selection;
    const currentIncrease=currentCandidate?.disposition==='increase'&&start&&currentCandidate.target==='direct.'+muscle&&
        currentCandidate.feedback?.weekId===weekId&&tolerated&&noDiscomfort&&availableTime&&consent;
    const currentReverse=currentCandidate?.disposition==='reverse'&&reverse&&currentCandidate.target===outcome?.target&&
        currentCandidate.feedback?.reviewedExperimentWeekId===outcome?.experimentWeekId&&currentCandidate.feedback?.weekId===weekId;
    const candidateCurrent=currentIncrease||currentReverse;
    const revise=setter=>e=>{onCancelCandidates();setter(e.target.type==='checkbox'?e.target.checked:e.target.value);};
    const selectIncrease=()=>onChange({disposition:'increase',target:'direct.'+muscle,feedback:{
        target:'direct.'+muscle,weekId,recovery:'adequate',discomfort:'none',availableTime:true,wantsDoseExperiment:true}});
    const selectReverse=()=>onChange({disposition:'reverse',target:outcome.target,feedback:{
        target:outcome.target,weekId,reviewedExperimentWeekId:outcome.experimentWeekId,wantsDoseReversal:true}});
    const submit=disposition=>onReview({kind:'resolve_volume_experiment',decision:{
        experimentWeekId:outcome.experimentWeekId,disposition,confirmed:true,
        ...(disposition==='retain_current_dose'?{weekId:report.currentWeekId,recovery:'adequate',discomfort:'none'}:{})}});
    return h('div',{'data-volume-experiment-panel':true},
        h('p',{className:'wpb-rewrite-support'},'Review actual completed training. A change in performance does not establish that the extra set caused it.'),
        hasExperiment&&action('Review volume experiment',()=>{onCancelCandidates();onRead();},busy,'tonal'),
        hasExperiment&&!report&&h('p',null,'Review the current experiment before starting another.'),
        report&&report.status!=='volume_experiment_view_ready'&&h('p',{role:'status'},label(report.reason??report.status)),
        outcome&&h('div',{'data-volume-experiment-outcome':outcome.outcome},
            h('h3',null,label(outcome.target.replace(/^direct\./,''))+' · '+label(outcome.outcome)),
            h('p',null,(outcome.baselineMilliSets/1000)+' → '+(outcome.proposedMilliSets/1000)+' direct sets/week'),
            h('p',null,outcome.completedFollowupWeeks+' of '+outcome.requiredFollowupWeeks+' completed follow-up weeks'),
            outcome.reason&&h('p',null,label(outcome.reason)),
            resolved?h('p',null,report.decision?'Recorded decision: '+label(report.decision.disposition):'A reviewed reversal is already recorded.'):
                measured?h('div',null,
                    h('p',null,'Confirm only if your current training volume feels manageable. Your planned sets stay the same.'),
                    h('label',null,h(UiField,{type:'checkbox',checked:tolerated,disabled:busy,onChange:revise(setTolerated)}),' Recovery is adequate'),
                    h('label',null,h(UiField,{type:'checkbox',checked:noDiscomfort,disabled:busy,onChange:revise(setNoDiscomfort)}),' No discomfort from this dose'),
                    action('Review retaining current dose',()=>submit('retain_current_dose'),busy||!tolerated||!noDiscomfort,'primary')):
                inconclusive?action('Review closure without conclusion',()=>submit('close_without_conclusion'),busy,'tonal'):
                    h('p',null,'Keep training as planned. There is not enough information to recommend a volume change yet.')),
        start&&h('details',null,h(UiSummary,{variant:'disclosure'},'Review a one-set experiment'),
            h('p',null,'Requires four stable comparable completed weeks, stalled performance, an eligible isolation exercise and room inside the original time and volume limits.'),
            h('label',null,'Muscle',h(UiField,{as:'select',value:muscle,disabled:busy,onChange:revise(setMuscle)},
                [...BUILDER_MUSCLES,'lats','upper_back'].map(m=>h('option',{key:m,value:m},label(m))))),
            !outcome&&h('div',null,
                h('label',null,h(UiField,{type:'checkbox',checked:tolerated,disabled:busy,onChange:revise(setTolerated)}),' Recovery is adequate'),
                h('label',null,h(UiField,{type:'checkbox',checked:noDiscomfort,disabled:busy,onChange:revise(setNoDiscomfort)}),' No discomfort')),
            outcome&&resolved&&h('div',null,
                h('label',null,h(UiField,{type:'checkbox',checked:tolerated,disabled:busy,onChange:revise(setTolerated)}),' Recovery is adequate'),
                h('label',null,h(UiField,{type:'checkbox',checked:noDiscomfort,disabled:busy,onChange:revise(setNoDiscomfort)}),' No discomfort')),
            h('label',null,h(UiField,{type:'checkbox',checked:availableTime,disabled:busy,onChange:revise(setAvailableTime)}),' Time for an extra set is available'),
            h('label',null,h(UiField,{type:'checkbox',checked:consent,disabled:busy,onChange:revise(setConsent)}),' I want to review a one-set experiment'),
            action('Find eligible exercises',selectIncrease,busy||!tolerated||!noDiscomfort||!availableTime||!consent,'tonal')),
        reverse&&action('Review removal of the experimental set',selectReverse,busy,'tonal'),
        candidateCurrent&&candidateReport?.status==='volume_candidates_ready'&&h('div',{'data-volume-experiment-candidates':true},
            h('h3',null,'Eligible exercise options'),
            h('p',null,'Choose an exercise to see how next week would change. Nothing has changed yet.'),
            candidateReport.candidates.map(c=>action((EXERCISES.find(e=>e.id===c.exerciseId)?.name??label(c.exerciseId))+' · '+c.before+' → '+c.after+' sets',
                ()=>onChange({...candidateReport.selection,selectedSlotId:c.slotId}),busy,'tonal',{key:c.slotId})),
            action('Cancel exercise selection',onCancelCandidates,busy,'tonal')));
}
function ScheduleEntryName({plan,entry}){
    const session=[...plan.weeks,...(plan.archivedBlocks??[]).flatMap(b=>b.weeks)].find(w=>w.id===entry.weekId)?.sessions.find(s=>s.dayId===entry.dayId);
    return 'Week '+entry.absoluteWeek+' · '+(session?sessionName(session):label(entry.dayId));
}
function CalendarReviewRows({proposal}){
    const plan=proposal.plan,entries=plan.calendar?.entries??[];
    return h('ul',{'data-exact-calendar-review':true},proposal.diff.map((change,i)=>{
        const entry=entries.find(e=>e.id===change.id);
        if(!entry)return h('li',{key:i},label(change.kind??change.status??'Schedule change')+' · '+(change.from??'Flexible')+' → '+(change.to??'Flexible'));
        return h('li',{key:i,'data-calendar-change-id':entry.id,'data-calendar-change-status':entry.status},
            h('strong',null,h(ScheduleEntryName,{plan,entry})),
            h('p',null,(change.from??'Flexible')+' → '+(change.to??'Flexible')+' · '+label(entry.status)),
            change.availability&&h('p',null,label(change.availability)),
            entry.status==='skipped'&&h('p',{'data-calendar-reviewed-skip-reason':true},'Skip reason: '+entry.skipReason),
            change.restoredSkip&&h('p',{'data-calendar-reviewed-restore-reason':true},'Original skip retained: '+change.restoredSkip.skipReason+' · '+change.restoredSkip.resolvedOn+' → '+change.restoredSkip.reopenedOn));
    }));
}
// Saved calendar entries are the only owner of this disclosure. Do not
// synthesize performed workouts from a skipped or restored schedule entry.
function ScheduleCorrectionHistory({plan}){
    const entries=plan.calendar?.entries??[];
    const rows=entries.filter(e=>e.status==='skipped'||e.recoveredSkips?.length);
    const [filter,setFilter]=useState('all');
    const shown=rows.filter(e=>filter==='all'||filter==='skipped'&&e.status==='skipped'||filter==='restored'&&e.recoveredSkips?.length);
    return h('details',{'data-schedule-correction-history':true},h(UiSummary,{variant:'disclosure'},'Skipped and restored workout history'),
        h('p',{className:'wpb-rewrite-support'},'Saved schedule history for the current plan. A skipped session is not a logged workout. Restored skip records remain attached to the original session identity.'),
        h('label',null,'Show',h(UiField,{as:'select',value:filter,'data-schedule-correction-filter':true,onChange:e=>setFilter(e.target.value)},
            [['all','All schedule corrections'],['skipped','Currently skipped'],['restored','Previously restored']].map(([id,name])=>h('option',{key:id,value:id},name)))),
        h('p',{role:'status','data-schedule-correction-count':shown.length},shown.length+' of '+rows.length+' workouts with saved skip history'),
        shown.map(e=>h('div',{key:e.id,'data-schedule-correction-session':e.id,'data-schedule-correction-status':e.status},
            h('h4',null,h(ScheduleEntryName,{plan,entry:e})),
            e.status==='skipped'&&h('p',{'data-current-skip-reason':e.skipReason},'Skipped '+e.resolvedOn+' · Original date: '+(e.date??'Flexible')+' · '+e.skipReason),
            (e.recoveredSkips??[]).map((r,i)=>h('p',{key:i,'data-recovered-skip-reason':r.skipReason,'data-skip-resolved-on':r.resolvedOn,'data-skip-reopened-on':r.reopenedOn},
                'Skipped '+r.resolvedOn+' · '+r.skipReason+' · Original date: '+(r.date??'Flexible')+' · Restored '+r.reopenedOn)),
            h('p',null,'Current status: '+label(e.status)))),
        !shown.length&&h('p',null,'No matching saved schedule corrections.'));
}
function IndividualScheduleEditor({view,busy,onReview}){
    const {plan,calendar}=view,entries=plan.calendar.entries,strict=calendar.mode==='strict';
    const eligible=entries.filter((e,i)=>e.status==='planned'&&plan.weeks.some(w=>w.id===e.weekId&&w.status!=='completed')&&
        !entries.some(x=>x.weekId===e.weekId&&x.status==='issued'));
    const skipped=entries.filter((e,i)=>e.status==='skipped'&&!e.workoutId&&e.resolvedOn<=calendar.today&&
        !entries.some(x=>x.status==='issued')&&!entries.slice(0,i).some(x=>x.status==='planned'||(x.status==='completed'&&(x.completedOn??x.date)>calendar.today))&&
        !entries.slice(i+1).some(x=>x.status==='completed'||x.status==='issued')&&(e.recoveredSkips??[]).length<32);
    const [id,setId]=useState(calendar.next?.id??eligible[0]?.id??''),[date,setDate]=useState(calendar.next?.date>=calendar.today?calendar.next.date:calendar.today);
    const [reason,setReason]=useState(''),[restoreId,setRestoreId]=useState(skipped[0]?.id??''),[restoreDate,setRestoreDate]=useState(calendar.today);
    const target=eligible.find(e=>e.id===id);
    const describe=e=>'Week '+e.absoluteWeek+' · '+sessionName(plan.weeks.find(w=>w.id===e.weekId)?.sessions.find(s=>s.dayId===e.dayId)??{dayId:e.dayId})+(e.date?' · '+e.date:'');
    const canSkip=!!target&&(strict?target.date<=calendar.today:target.id===calendar.next?.id);
    const validDate=value=>dayNumber(value)!==null&&value>=calendar.today;
    return h('details',{'data-individual-schedule-editor':true},h(UiSummary,{variant:'disclosure'},'Manage individual workouts'),
        h('p',null,'Review a single workout change. Moving one date does not shift the remaining schedule; invalid order or recovery spacing will be refused. Skipping does not log performed sets.'),
        eligible.length>0&&h('div',null,
            h('label',null,'Workout to change',h(UiField,{as:'select',value:id,disabled:busy,'data-individual-session':true,onChange:e=>{
                const next=eligible.find(x=>x.id===e.target.value);setId(e.target.value);setDate(next?.date>=calendar.today?next.date:calendar.today);setReason('');
            }},eligible.map(e=>h('option',{key:e.id,value:e.id},describe(e))))),
            strict&&h('form',{onSubmit:e=>{e.preventDefault();if(target&&validDate(date)&&date!==target.date)onReview({kind:'calendar',calendar:{action:'move_session',sessionId:target.id,date}});}},
                h('label',null,'New date for this workout only',h(UiField,{type:'date',required:true,min:calendar.today,value:date,disabled:busy,'data-individual-date':true,onChange:e=>setDate(e.target.value)})),
                action('Review single workout move',undefined,busy||!target||!validDate(date)||date===target.date,'tonal',{type:'submit'})),
            h('form',{onSubmit:e=>{e.preventDefault();if(canSkip&&reason.trim())onReview({kind:'calendar',calendar:{action:'skip',sessionId:target.id,reason:reason.trim()}});}},
                h('label',null,'Reason for skipping',h(UiField,{value:reason,maxLength:120,required:true,disabled:busy||!canSkip,'data-individual-skip-reason':true,onChange:e=>setReason(e.target.value)})),
                !canSkip&&h('p',null,'Only due or missed dated workouts, or the next flexible workout, can be skipped here.'),
                action('Review workout skip',undefined,busy||!canSkip||!reason.trim(),'tonal',{type:'submit'}))),
        !eligible.length&&h('p',null,'No unissued workouts available to change.'),
        skipped.length>0&&h('form',{'data-restore-skipped-workout':true,onSubmit:e=>{e.preventDefault();if(skipped.some(x=>x.id===restoreId)&&(!strict||validDate(restoreDate)))onReview({kind:'calendar',calendar:{action:'restore_skipped',sessionId:restoreId,...(strict?{date:restoreDate}:{})}});}},
            h('h3',null,'Restore a skipped workout'),
            h('p',null,'Only an unperformed skipped workout with no later issued or completed workout can be restored. The skip remains in the correction history. Dated restoration may move later workouts forward.'),
            h('label',null,'Skipped workout',h(UiField,{as:'select',value:restoreId,disabled:busy,'data-skipped-session':true,onChange:e=>setRestoreId(e.target.value)},skipped.map(e=>h('option',{key:e.id,value:e.id},describe(e))))),
            strict&&h('label',null,'Restore on date',h(UiField,{type:'date',required:true,min:calendar.today,value:restoreDate,disabled:busy,'data-skipped-restore-date':true,onChange:e=>setRestoreDate(e.target.value)})),
            action('Review skipped workout restoration',undefined,busy||!restoreId||strict&&!validDate(restoreDate),'tonal',{type:'submit'})));
}
function hasPercentagePlan(plan){
    return !!plan&&(!!plan.trainingMaxBases?.length||plan.weeks.some(w=>w.sessions.some(s=>s.exercises.some(e=>e.prescription?.percentageProtocol))));
}
function NativeWaveAppendPanel({plan,busy,onLoad,onReview}){
    const [options,setOptions]=useState(null),[increments,setIncrements]=useState({}),[refusal,setRefusal]=useState(null);
    const lifts=options?.status==='native_wave_options_ready'?options.lifts:[];
    const ready=lifts.length>0&&lifts.every(x=>increments[x.slotId]?.trim()&&Number.isFinite(Number(increments[x.slotId]))&&Number(increments[x.slotId])>0);
    const safeCode=x=>typeof x==='string'&&/^[A-Z][A-Z0-9_]{1,95}$/.test(x)?x:'WAVE_REVIEW_UNRESOLVED';
    return h('div',{'data-native-wave-panel':true},
        h('p',null,'After completing a compatible native 5/3/1 wave, review four more weeks with the same exercises and audited constraints. The engine may hold the prior training max. No new wave or load is saved without your approval.'),
        action('Load completed 5/3/1 wave options',()=>onLoad(r=>{setOptions(r);setIncrements({});setRefusal(null);}),busy,'tonal'),
        options&&options.status!=='native_wave_options_ready'&&h('p',{role:'status','data-native-wave-unavailable':true},'A compatible completed wave is not available: '+safeCode(options.reason)),
        lifts.length>0&&h('form',{onSubmit:e=>{e.preventDefault();if(ready)onReview(lifts.map(x=>({slotId:x.slotId,increment:Number(increments[x.slotId])})),r=>setRefusal(r.status==='operation_review'?null:safeCode(r.detail?.reason??r.reason)));}},
            h('p',null,'Completed weeks '+options.sourceWeeks.join(', ')+'. Review every main lift together.'),
            lifts.map(x=>h('div',{key:x.slotId},h('strong',null,planExerciseName(plan,x.exerciseId)+' · '+x.load+' '+x.unit),
                h('p',null,x.gymLabel+' · '+x.equipmentLabel),
                h('label',null,'Requested increment ('+x.unit+')',h(UiField,{type:'number',min:.01,step:.01,inputMode:'decimal',required:true,
                    'data-native-wave-increment':x.slotId,value:increments[x.slotId]??'',disabled:busy,onChange:e=>{setIncrements(old=>({...old,[x.slotId]:e.target.value}));setRefusal(null);}})))),
            action('Review next 5/3/1 wave',undefined,busy||!ready,'tonal',{type:'submit'})),
        refusal&&h('p',{role:'status','data-native-wave-refusal':refusal},'The engine did not approve this wave: '+refusal+'. Your current plan and entered choices are retained.'));
}
function NativeWaveAppendReview({review}){
    const {plan,transition}=review.proposal,ids=transition.appendedWeekIds??[],weeks=plan.weeks.filter(w=>ids.includes(w.id));
    return h('div',{'data-native-wave-review':true},
        h('p',null,'Four new audited weeks are appended only after approval. All completed workouts and their load bases remain unchanged.'),
        (review.nativeWaveForecast?.forecasts??[]).map(f=>h('div',{key:f.slotId,'data-native-wave-forecast':f.slotId},
            h('p',{'data-native-wave-reviewed-basis':f.slotId},planExerciseName(plan,f.identity.exerciseId)+' · '+f.previous+' → '+f.proposed+' '+f.unit+' · '+label(f.reason)),
            h('p',{'data-native-wave-equipment':f.identity.equipmentInstanceId},f.gymLabel+' · '+f.equipmentLabel+' · '+f.identity.attachmentId),
            h('p',null,'Requested increment: '+f.requestedIncrement+' '+f.unit),
            h('details',null,h(UiSummary,{variant:'disclosure'},'Completed evidence'),
                h('ul',null,f.samples.map(x=>h('li',{key:x.workoutId,'data-native-wave-source':x.workoutId},
                    'Block week '+x.week+' · '+x.load+' '+f.unit+' × '+x.reps+' · '+x.rir+' RIR'+(x.estimated1RM===null?' · Not used for estimated max':' · Estimated max '+x.estimated1RM.toFixed(1)+' '+f.unit))))),
            h('ul',{'data-native-wave-load-forecast':true},f.weeks.map(w=>h('li',{key:w.weekId,'data-native-wave-forecast-week':w.week},
                'Week '+w.week,h('ol',null,w.targets.map(t=>h('li',{key:t.position,'data-native-wave-forecast-load':t.load},
                    t.load+' '+f.unit+' × '+t.reps+' · '+t.rir+' RIR'+(t.amrap?' · Optional extra reps with reserve':''))))))))),
        weeks.map(w=>h('div',{key:w.id,'data-native-wave-week':w.absoluteWeek},h('p',null,'Week '+w.absoluteWeek+' · '+w.audit.workingSets+' working sets'),
            h(ReviewedWeekRoster,{week:w,plan}),
            h('details',null,h(UiSummary,{variant:'disclosure'},'Saved day limits'),
                h('ul',null,(review.nativeWaveForecast?.weekDays[weeks.indexOf(w)]??[]).map(day=>h('li',{key:day.id,'data-native-wave-day-limit':day.id},
                    label(day.id)+' · '+Math.floor(day.maximumSeconds/60)+' min maximum · '+day.maxBarbellVisits+' barbell visits maximum')))))),
        h('p',null,'This reviewed append is not Auto Coach phase rotation. Later regeneration requires its own compatible construction review.'));
}
function InitialPercentageBasisPanel({plan,busy,onLoad,onReview}){
    const [options,setOptions]=useState(null),[scopeId,setScopeId]=useState(''),[bindingId,setBindingId]=useState(''),[load,setLoad]=useState(''),[mode,setMode]=useState('initialize');
    const shared=mode.startsWith('shared_'),recalibrate=['recalibrate','return_recalibrate','shared_recalibrate','shared_return_recalibrate'].includes(mode),
        returning=mode==='return_recalibrate'||mode==='shared_return_recalibrate',recover=mode==='recover'||mode==='shared_recover',
        protocolAdvance=mode==='protocol_advance'||mode==='protocol_reset',reset=mode==='protocol_reset',
        rebind=mode==='rebind',advance=mode==='advance'||mode==='shared_advance'||protocolAdvance,
        scopes=(mode==='shared_initialize'?options?.sharedInitialScopes:mode==='shared_advance'?options?.sharedAdvanceScopes:
            mode==='shared_recover'?options?.sharedRecoverScopes:shared&&recalibrate?options?.sharedRecalibrationScopes:
            mode==='protocol_advance'?options?.protocolAdvanceScopes:reset?options?.protocolResetScopes:
            recalibrate?options?.recalibrationScopes:recover?options?.recoverScopes:advance?options?.advanceScopes:rebind?options?.rebindScopes:options?.scopes)??[];
    const sharedLabel=k=>k==='531beg-fsl-v1'?'5/3/1 Beginner + FSL':'Texas Method';
    const scope=scopes.find(x=>x.id===scopeId),binding=scope?.bindings.find(x=>x.id===bindingId);
    const loadOptions=next=>onLoad(result=>{setMode(next);setOptions(result);setScopeId('');setBindingId('');setLoad('');});
    const ready=!!binding&&load.trim()!==''&&Number.isFinite(Number(load))&&Number(load)>0;
    return h('div',{'data-initial-percentage-panel':true},
        h('p',null,'Percentage prescriptions use an explicitly approved load basis for the exact lift, block and equipment. A basis is not a logged lift or an estimated maximum.'),
        (plan.trainingMaxBases??[]).map(b=>h('div',{key:b.blockId+':'+b.identity.slotId,'data-saved-percentage-basis':b.identity.slotId,'data-basis-load':b.load},
            h('strong',null,planExerciseName(plan,b.identity.exerciseId)+' · '+label(b.kind)+' '+b.load+' '+b.unit),
            h('p',null,b.blockId+' · '+b.identity.gymId+' · '+b.identity.equipmentInstanceId+' · '+b.identity.attachmentId+
                (b.sharedGroup?' · '+sharedLabel(b.sharedGroup)+' · '+b.identity.slotId:'')))),
        (plan.percentageRecalibrations??[]).map(r=>h('div',{key:r.blockId+':'+r.slotId+':'+r.fromWeek,'data-saved-percentage-recalibration':r.slotId,'data-recalibrated-load':r.basis.load},
            h('strong',null,planExerciseName(plan,r.basis.identity.exerciseId)+' · '+r.basis.load+' '+r.basis.unit),
            h('p',null,'Effective block week '+r.fromWeek+' · '+r.blockId+(r.interruption?' · Returning after '+r.interruption.days+' days':' · Reviewed effort shortfall')))),
        h('p',{className:'wpb-rewrite-support'},'Review individual and shared bases, subsequent blocks, or a lower basis after an actual effort shortfall or training interruption.'),
        action('Load initial basis options',()=>loadOptions('initialize'),busy,'tonal'),
        (plan.trainingMaxBases??[]).some(b=>b.sharedGroup===undefined)&&action('Load equipment rebind options',()=>loadOptions('rebind'),busy,'tonal'),
        (plan.trainingMaxBases??[]).some(b=>b.sharedGroup===undefined)&&action('Load next 5/3/1 basis options',()=>loadOptions('advance'),busy,'tonal'),
        plan.weeks.some(w=>w.sessions.some(s=>s.exercises.some(e=>['nsuns','madcow','gvt','rippler','jt','gzclp'].includes(e.prescription?.percentageProtocol?.scheme))))&&
            action('Load next protocol options',()=>loadOptions('protocol_advance'),busy,'tonal'),
        plan.weeks.some(w=>w.sessions.some(s=>s.exercises.some(e=>e.prescription?.percentageProtocol?.scheme==='gzclp'&&e.prescription.percentageProtocol.stage===3)))&&
            action('Load GZCLP reset options',()=>loadOptions('protocol_reset'),busy,'tonal'),
        plan.weeks.some(w=>w.sessions.some(s=>s.exercises.some(e=>['531beg','texas'].includes(e.prescription?.percentageProtocol?.scheme))))&&
            action('Load shared basis options',()=>loadOptions('shared_initialize'),busy,'tonal'),
        (plan.trainingMaxBases??[]).some(b=>b.sharedGroup!==undefined)&&h('div',null,
            action('Load next shared basis options',()=>loadOptions('shared_advance'),busy,'tonal'),
            action('Load shared recovery options',()=>loadOptions('shared_recover'),busy,'tonal')),
        (plan.trainingMaxBases??[]).some(b=>b.sharedGroup==='531beg-fsl-v1')&&h('div',null,
            action('Review linked mid-block reduction',()=>loadOptions('shared_recalibrate'),busy,'tonal'),
            action('Review linked return after time off',()=>loadOptions('shared_return_recalibrate'),busy,'tonal')),
        (plan.trainingMaxBases??[]).some(b=>b.sharedGroup===undefined)&&h('div',null,
            action('Review a mid-block reduction',()=>loadOptions('recalibrate'),busy,'tonal'),
            action('Review return after time off',()=>loadOptions('return_recalibrate'),busy,'tonal'),
            action('Load recovery block options',()=>loadOptions('recover'),busy,'tonal')),
        options?.status==='initial_percentage_options_ready'&&h('div',{'data-initial-percentage-options':true,'data-percentage-mode':mode},
            rebind&&h('p',null,'Choose different registered equipment or attachment in the same gym and unit. Enter a new explicit basis; the old numerical basis is never transferred automatically. Completed exposures cannot be rebound.'),
            advance&&!shared&&!protocolAdvance&&h('p',null,'Review a small requested increment for a saved subsequent 5/3/1 block. The engine may keep the previous training max. All four preceding exposures must qualify on the same equipment.'),
            protocolAdvance&&h('p',null,reset?'Review a conservative reset after verified difficult GZCLP singles. The next saved block must use stage 1.':'Review the next saved protocol using its own progression rules and completed-workout evidence. A new load or stage is never applied automatically.'),
            shared&&!recalibrate&&!recover&&h('p',null,advance?'Review one requested increment for the complete linked group. All preceding exposures must qualify and the engine may hold the previous basis.':'Select one registered equipment identity and one explicitly entered basis for every linked exposure. The group is approved together, never one slot at a time.'),
            recalibrate&&h('p',null,(returning?'Review a lower basis after a verified 21–90 day training interruption. Only the unissued remainder is affected.':'Review a lower basis after a verified hard effort shortfall. Completed work remains intact.')+(shared?' All linked members change together.':'')),
            recover&&h('p',null,shared?'Review one reduced or carried basis for the next complete linked block. The engine requires exact completed predecessor evidence.':'Review a reduced or carried recovery basis for the next compatible 5/3/1 block. The engine requires exact completed predecessor evidence.'),
            !scopes.length?h('p',null,recalibrate?'No compatible percentage block has a completed prefix and an unissued remainder.':recover?'No compatible completed recovery predecessor is available.':shared?(advance?'No complete shared predecessor is eligible for advancement.':'No unissued initial shared group is eligible.'):protocolAdvance?'No compatible completed protocol predecessor is available.':advance?'No saved next individual 5/3/1 block has a completed predecessor.':rebind?'No unissued individual initial basis is eligible for equipment rebinding.':'No unissued individual initial percentage block is available.'):
                h('form',{onSubmit:e=>{e.preventDefault();if(ready)onReview({mode,scopeId,gymId:binding.gymId,equipmentInstanceId:binding.equipmentInstanceId,attachmentId:binding.attachmentId,load:Number(load)});}},
                    h('label',null,'Lift and block',h(UiField,{as:'select',value:scopeId,disabled:busy,'data-percentage-scope':true,onChange:e=>{setScopeId(e.target.value);setBindingId('');setLoad('');}},
                        h('option',{value:''},'Choose lift and block'),scopes.map(x=>h('option',{key:x.id,value:x.id},planExerciseName(plan,x.exerciseId)+' · '+(shared?sharedLabel(x.groupKind):label(x.scheme))+' · Weeks '+x.firstWeek+'–'+x.lastWeek)))),
                    scope?.priorStage&&h('p',{'data-protocol-stage-pair':scope.priorStage+':'+scope.nextStage},'Saved stage transition: '+scope.priorStage+' → '+scope.nextStage),
                    scope?.members&&h('ul',{'data-shared-scope-members':true},scope.members.map(m=>h('li',{key:m.slotId,'data-shared-member':m.slotId},label(m.part)+' · '+m.slotId))),
                    scope?.previousBasis&&h('p',{'data-rebind-previous-basis':scope.previousBasis.load},'Current basis: '+scope.previousBasis.load+' '+scope.previousBasis.unit+' · '+scope.previousBasis.identity.equipmentInstanceId+' · '+scope.previousBasis.identity.attachmentId),
                    scope&&h('label',null,'Registered equipment',h(UiField,{as:'select',value:bindingId,disabled:busy,'data-percentage-binding':true,onChange:e=>{setBindingId(e.target.value);setLoad('');}},
                        h('option',{value:''},'Choose exact equipment'),scope.bindings.map(x=>h('option',{key:x.id,value:x.id},x.gymLabel+' · '+x.equipmentLabel+' · '+x.attachmentId+' · '+x.unit)))),
                    scope&&!scope.bindings.length&&h('p',null,advance?'The exact predecessor equipment and unit are not available.':rebind?'No different verified equipment is available in the same gym and unit.':'No registered verified load stock for this lift. Configure your gym first.'),
                    binding&&h('label',null,(recalibrate||recover?'Requested reduced or recovery basis':reset?'Requested reset load':advance?'Requested increment':(rebind?'New explicit ':'Initial ')+label(scope.basisKind))+' ('+binding.unit+')',h(UiField,{type:'number',min:.01,step:.01,inputMode:'decimal',required:true,
                        value:load,disabled:busy,'data-percentage-load':true,onChange:e=>setLoad(e.target.value)})),
                    action(recalibrate?'Review reduced remaining basis':recover?'Review next recovery basis':shared?(advance?'Review next shared basis':'Review initial shared basis'):protocolAdvance?'Review next protocol basis':advance?'Review next 5/3/1 basis':rebind?'Review percentage equipment rebind':'Review initial percentage basis',undefined,busy||!ready,'tonal',{type:'submit'}))),
        options&&options.status!=='initial_percentage_options_ready'&&h('p',{role:'status'},label(options.reason??'Registered equipment review unavailable')));
}
function InitialPercentageBasisReview({review,plan}){
    const f=review.initialPercentageForecast,b=f?.basis;
    if(!b)return null;
    return h('div',{'data-initial-percentage-review':true,'data-percentage-rebind-review':f.mode==='rebind'?true:undefined,'data-percentage-advance-review':f.mode==='advance'?true:undefined,
        'data-shared-percentage-review':f.groupKind,'data-shared-percentage-mode':f.groupKind?f.mode:undefined,
        'data-percentage-recalibration-review':f.record||f.records?f.mode:undefined,'data-percentage-recovery-review':['recover','shared_recover'].includes(f.mode)?true:undefined},
        f.groupKind&&h('p',null,(f.groupKind==='531beg-fsl-v1'?'5/3/1 Beginner + FSL':'Texas Method')+' · All linked exposures are approved atomically.'),
        f.bases&&h('ul',{'data-reviewed-shared-members':true},f.bases.map(basis=>h('li',{key:basis.identity.slotId,'data-reviewed-shared-slot':basis.identity.slotId},
            basis.identity.slotId+' · '+basis.load+' '+basis.unit))),
        h('h3',null,planExerciseName(plan,b.identity.exerciseId)+' · '+label(b.kind)),
        f.previousBasis&&h('p',{'data-reviewed-previous-percentage-basis':f.previousBasis.load},
            'Previous basis: '+f.previousBasis.load+' '+f.previousBasis.unit+' · '+f.previousBasis.identity.equipmentInstanceId+' · '+f.previousBasis.identity.attachmentId+(f.record||f.records?'. Earlier issued weeks retain their original basis.':['recover','shared_recover','advance','shared_advance','protocol_advance','protocol_reset'].includes(f.mode)?'. The completed block retains its basis history.':'. This is replaced only for the unissued initial block.')), 
        f.groupKind&&f.mode==='shared_advance'&&h('div',{'data-shared-advance-reason':f.evidence.reason},
            h('p',null,/_EARNED_/.test(f.evidence.reason)?'Verified linked exposures support the requested increase.':'Keep the previous shared basis; the linked effort, capacity or stock does not support an increase.'),
            h('ul',null,(f.evidence.completed??f.evidence.workouts??[]).map(x=>h('li',{key:x.workoutId+':'+(x.tier??x.dayType),'data-shared-advance-source':x.workoutId},
                label(x.tier??x.dayType)+' · '+(x.week?'Week '+x.week+' · ':'')+(x.sets??x.completedSets)+' completed sets')))),
        f.records&&h('div',{'data-effective-percentage-week':f.effectiveWeek},
            h('p',null,'Effective block week '+f.effectiveWeek+' · All linked members change together.'),
            f.records[0].interruption&&h('p',null,'Verified training interruption: '+f.records[0].interruption.days+' days.'),
            h('ul',null,f.evidence.members.map(m=>h('li',{key:m.slotId,'data-shared-recalibration-source':m.workoutId},
                m.slotId+' · Source workout '+m.workoutId+' · '+(m.hardPositions.length?'Hard set positions '+m.hardPositions.join(', '):'No hard set shortfall'))))),
        f.mode==='shared_recover'&&h('div',{'data-shared-recovery-reason':f.evidence.reason},
            h('p',null,f.evidence.reason==='SHARED_RECOVERY_RENEWAL'?'Carry the reviewed reduced linked basis into the next block.':'Review the approved shared reduction.'),
            h('ul',null,(f.evidence.members??[]).map((m,i)=>h('li',{key:i,'data-shared-recovery-member':f.bases[i].identity.slotId},
                f.bases[i].identity.slotId+' · Reference workout '+m.referenceWorkoutId,
                h('ul',null,m.workoutIds.map(id=>h('li',{key:id,'data-shared-recovery-source':id},id)))))),
            h('ul',null,(f.evidence.hardPositions??[]).map(m=>h('li',{key:m.workoutId,'data-shared-recovery-hard-source':m.workoutId},
                m.workoutId+' · Hard set positions '+m.positions.join(', '))))),
        f.record&&h('div',{'data-effective-percentage-week':f.effectiveWeek},
            h('p',null,'Effective block week '+f.effectiveWeek+' · source workout '+f.evidence.workoutId),
            h('p',null,f.record.interruption?'Verified training interruption: '+f.record.interruption.days+' days.':'Verified hard set positions: '+f.evidence.hardPositions.join(', ')),
            h('p',null,'Original completed basis and receipts are retained.')),
        f.mode==='recover'&&h('div',{'data-percentage-recovery-reason':f.evidence.reason},
            h('p',null,f.evidence.reason==='RECOVERY_CARRY_REDUCED_BASIS'?'Carry the reviewed reduced basis.':'Review the approved reduction.'),
            h('p',null,'Reference workout '+f.evidence.referenceWorkoutId),
            h('ul',null,f.evidence.workoutIds.map(id=>h('li',{key:id,'data-percentage-recovery-source':id},id)))),
        ['protocol_advance','protocol_reset'].includes(f.mode)&&h('div',{'data-protocol-advance-reason':f.evidence.reason,'data-protocol-advance-scheme':f.scheme},
            h('p',null,/_EARNED_/.test(f.evidence.reason)?'Verified performance supports an increase.':f.evidence.reason==='GZCLP_STAGE_ADVANCE_SAME_LOAD'?'Verified hard rep miss supports the saved next stage at the same load.':f.evidence.reason==='GZCLP_APPROVED_CONSERVATIVE_RESET'?'Verified difficult singles support the reviewed reset.':'Keep the previous load; the protocol’s verified performance or stock criteria do not support an increase.'),
            h('p',null,f.evidence.previousLoad+' → '+f.evidence.nextLoad+' '+b.unit),
            f.evidence.previousStage!==undefined&&h('p',{'data-protocol-reviewed-stage':f.evidence.previousStage+':'+f.evidence.nextStage},'Stage '+f.evidence.previousStage+' → '+f.evidence.nextStage+' · '+f.evidence.previousSets+' → '+f.evidence.nextSets+' sets'),
            f.evidence.completedSets!==undefined&&h('p',null,f.evidence.completedSets+' completed sets · '+f.evidence.completedReps+' reps · Minimum reserve '+f.evidence.minimumReserve),
            f.evidence.referencePosition!==undefined&&h('p',null,'Reference set '+f.evidence.referencePosition+' · '+f.evidence.topReps+' reps · '+f.evidence.topRir+' RIR · '+f.evidence.completedWorkingSets+' completed sets'),
            h('ul',null,(f.evidence.workoutIds??(f.evidence.workoutId?[f.evidence.workoutId]:[])).map(id=>h('li',{key:id,'data-protocol-advance-source':id},'Verified workout '+id))),
            (f.evidence.primaryEvidence??[]).map(x=>h('p',{key:x.week,'data-protocol-wave-week':x.week},'Week '+x.week+' · Set '+x.position+' · '+x.actualLoad+' '+b.unit+' × '+x.actualReps+' · '+x.actualRir+' RIR'))),
        f.evidence&&!f.groupKind&&!f.record&&!['recover','protocol_advance','protocol_reset'].includes(f.mode)&&h('div',{'data-percentage-advance-evidence':f.evidence.reason},
            h('p',null,f.evidence.reason==='TRAINING_MAX_EARNED_INCREMENT'?'Requested increase supported by verified productive exposures.':f.evidence.reason==='TRAINING_MAX_HOLD_CLOCK_INTERRUPTION'?'Keep previous basis because the productive clock evidence was interrupted.':'Keep previous basis; verified capacity did not support the requested increase.'),
            h('p',null,'Requested increment: '+f.evidence.requestedIncrement+' '+b.unit+' · Supported training max: '+(f.evidence.supportedTrainingMax===null?'Unavailable':f.evidence.supportedTrainingMax+' '+b.unit)),
            h('ul',null,(f.evidence.samples??[]).map(x=>h('li',{key:x.workoutId,'data-percentage-advance-source':x.workoutId},'Week '+x.week+' · '+x.load+' '+b.unit+' × '+x.reps+' · '+x.rir+' RIR'+(x.estimated1RM===null?' · Not used for capacity': ' · Estimated 1RM '+x.estimated1RM.toFixed(2)+' '+b.unit))))),
        h('p',{'data-reviewed-percentage-basis':b.load},b.load+' '+b.unit+' · '+f.gymLabel+' · '+f.equipmentLabel+' · '+b.identity.attachmentId),
        h('p',null,'Forecasts use the registered load stock and exact saved protocol. Approval saves the basis only; it does not log sets, move dates or start a workout.'),
        f.forecasts.map(w=>h('div',{key:w.weekId+':'+(w.slotId??''),'data-percentage-forecast-week':w.absoluteWeek,'data-shared-forecast-slot':w.slotId},
            h('h4',null,'Week '+w.absoluteWeek+(w.part?' · '+label(w.part):'')),
            h('ul',null,w.targets.map((t,i)=>h('li',{key:i,'data-percentage-forecast-load':t.load,'data-percentage-forecast-permille':t.permille},
                'Set '+(i+1)+' · '+t.load+' '+t.unit+' × '+t.reps+' · '+t.rir+' RIR · '+(t.permille/10)+'%'+(t.amrap?' · Optional rep-out':'')))))));
}
function PeakEventAssessment({assessment,plan}){
    if(!assessment||assessment.status!=='peak_event_review')return h('p',{role:'status'},'Event timing review unavailable: '+label(assessment?.reason??'No assessment'));
    const {event,lifts,conflicts}=assessment;
    const conflictText={EVENT_DATE_PASSED:'The event date has passed.',TRAINING_INSIDE_REST_WINDOW:'Training falls inside the requested rest window.',
        FLEXIBLE_FORECAST_INCOMPLETE:'Flexible workouts have no confirmed dates.',PAST_PLANNED_SESSION:'An uncompleted planned workout is in the past.',
        REQUIRED_PEAK_EXPOSURE_SKIPPED:'A required peak or taper exposure was skipped.',TAPER_FINISH_TOO_EARLY:'The taper may finish too early.',
        PRODUCTIVE_PEAK_TOO_EARLY:'The productive peak may finish too early.'};
    return h('div',{'data-peak-event-assessment':assessment.state},
        h('p',null,label(event.kind)+' · '+event.date+' · '+event.minimumRestDays+' rest days'),
        h('p',null,assessment.remainingPeakSessions+' remaining peak workouts · '+label(assessment.state)),
        h('ul',null,lifts.map(l=>h('li',{key:l.exerciseId},planExerciseName(plan,l.exerciseId)+
            ' · Productive: '+(l.productive?.date??(l.productive?'Undated':'Missing'))+' · Taper: '+(l.taper?.date??(l.taper?'Undated':'Missing'))))),
        conflicts.length>0&&h('ul',{'data-peak-event-conflicts':true},conflicts.map((c,i)=>h('li',{key:i,'data-peak-conflict':c.kind},
            (conflictText[c.kind]??label(c.kind))+(c.date?' '+c.date:'')+(c.exerciseId?' · '+planExerciseName(plan,c.exerciseId):'')+(c.count?' · '+c.count+' workouts':''),
            c.sessionId&&h('span',null,' · '+c.sessionId)))),
        h('p',{className:'wpb-rewrite-support'},'This review does not change training dates or authorize a maximum attempt.'));
}
function PeakEventForecast({view,busy,onForecast}){
    const {plan,calendar}=view;
    const last=plan.calendar.entries.findLastIndex(e=>plan.weeks.some(w=>w.id===e.weekId&&w.blockId===plan.peakEvent.blockId));
    const pending=plan.calendar.entries.slice(0,last+1).filter(e=>e.status==='planned');
    const [dates,setDates]=useState({}),[review,setReview]=useState(null);
    const forecast=pending.filter(e=>dates[e.id]).map(e=>({sessionId:e.id,date:dates[e.id]}));
    return h('details',{'data-peak-forecast':true},h(UiSummary,{variant:'disclosure'},'Review possible training dates'),
        h('p',null,'Hypothetical dates only. Leave any uncertain workout blank. No actual dates or prescriptions will change.'),
        pending.map(e=>h('label',{key:e.id},h(ScheduleEntryName,{plan,entry:e}),h(UiField,{type:'date',min:calendar.today,value:dates[e.id]??'',disabled:busy,
            'data-peak-forecast-session':e.id,onChange:ev=>{setReview(null);setDates(old=>({...old,[e.id]:ev.target.value}));}}))),
        action('Review hypothetical peak dates',()=>onForecast(forecast,setReview),busy||!forecast.length,'tonal'),
        review&&h('div',{'data-peak-forecast-result':review.status},h(PeakEventAssessment,{assessment:review,plan})),
        review&&action('Discard peak forecast',()=>setReview(null),busy,'text'));
}
function PeakStrengthTestPanel({view,busy,onTest}){
    const {plan,calendar}=view,event=plan.peakEvent;
    const [exerciseId,setExerciseId]=useState(''),[result,setResult]=useState(null);
    return h('details',{'data-peak-strength-test':true},h(UiSummary,{variant:'disclosure'},'Optional submaximal strength test review'),
        h('p',null,'Only an aligned, completed peak and taper on the event date qualify. The review requires exact replayed working sets, matching equipment, registered stock and sufficient rest. This never starts or logs a workout.'),
        h('label',null,'Event lift',h(UiField,{as:'select',value:exerciseId,disabled:busy,'data-peak-test-lift':true,onChange:e=>{setExerciseId(e.target.value);setResult(null);}},
            h('option',{value:''},'Choose lift'),event.exerciseIds.map(id=>h('option',{key:id,value:id},planExerciseName(plan,id))))),
        action('Review optional strength test',()=>onTest(exerciseId,setResult),busy||!exerciseId,'tonal'),
        result&&h('div',{'data-peak-test-result':result.status,'data-peak-test-reason':result.reason},
            result.status==='event_strength_test_review'?h('div',{'data-peak-test-target':result.target.load,'data-peak-test-unit':result.target.unit,
                'data-peak-test-reps':result.target.reps,'data-peak-test-rir':result.target.rir},
                h('p',null,'Optional single: '+result.target.load+' '+result.target.unit+' · '+result.target.reps+' rep · '+result.target.rir+' RIR'),
                h('p',null,'Exact equipment: '+result.identity.gymId+' · '+result.identity.equipmentInstanceId+' · '+result.identity.attachmentId),
                h('p',null,'Prior estimated 1RM: '+result.priorEstimated1RM.toFixed(2)+' '+result.target.unit),
                h('ul',null,result.referenceWorkouts.map(r=>h('li',{key:r.workoutId,'data-peak-test-source':r.workoutId},new Date(r.finishedAt).toLocaleString()+' · '+r.load+' '+result.target.unit+' × '+r.reps+' · '+r.rir+' RIR'))),
                h('p',null,'This is not a maximum attempt or authorization to perform a test.')):
                h('p',{role:'status'},result.reason==='COMPLETED_ALIGNED_TEST_EVENT_REQUIRED'?
                    'Complete the aligned peak and taper and return on the strength test date before requesting this review.':label(result.reason??'Strength test review unavailable')),
            action('Close strength test review',()=>setResult(null),busy,'text')));
}
function PeakEventEditor({view,busy,onReview,onForecast,onTest}){
    const {plan,calendar}=view,choices=view.peakEventChoices??[],saved=plan.peakEvent;
    const [blockId,setBlock]=useState(saved?.blockId??choices[0]?.blockId??''),[date,setDate]=useState(saved?.date??''),
        [kind,setKind]=useState(saved?.kind??'strength_test'),[rest,setRest]=useState(saved?.minimumRestDays??2),[ids,setIds]=useState(saved?.exerciseIds??[]);
    const choice=choices.find(c=>c.blockId===blockId),selected=ids.filter(id=>choice?.exerciseIds.includes(id));
    const valid=!!choice&&selected.length>0&&selected.length<=6&&dayNumber(date)!==null&&date>=calendar.today;
    return h('div',{'data-peak-event-editor':true},
        saved?h(PeakEventAssessment,{assessment:view.peakEventAssessment,plan}):h('p',null,'No peak event configured.'),
        !choices.length&&h('p',null,'No compatible unfinished peak block is available. A verified productive exposure and taper are required.'),
        choices.length>0&&h('form',{onSubmit:e=>{e.preventDefault();if(valid)onReview({kind:'peak_event',peakEvent:{action:'set',blockId,date,kind,exerciseIds:selected,minimumRestDays:rest}});}},
            h('label',null,'Peak block',h(UiField,{as:'select',value:blockId,disabled:busy,'data-peak-block':true,onChange:e=>{setBlock(e.target.value);setIds([]);}},h('option',{value:''},'Choose peak block'),
                choices.map(c=>h('option',{key:c.blockId,value:c.blockId},'Weeks '+c.firstWeek+'–'+c.lastWeek)))),
            h('label',null,'Event date',h(UiField,{type:'date',required:true,value:date,min:calendar.today,disabled:busy,'data-peak-date':true,onChange:e=>setDate(e.target.value)})),
            h('label',null,'Event type',h(UiField,{as:'select',value:kind,disabled:busy,onChange:e=>setKind(e.target.value)},['strength_test','competition','training_goal'].map(k=>h('option',{key:k,value:k},label(k))))),
            h('label',null,'Minimum rest days',h(UiField,{as:'select',value:rest,disabled:busy,onChange:e=>setRest(Number(e.target.value))},[1,2,3,4,5,6,7].map(n=>h('option',{key:n,value:n},n)))),
            choice&&h('div',null,h('p',null,'Select lifts for this event'),choice.exerciseIds.map(id=>h('label',{key:id},
                h(UiField,{type:'checkbox',checked:selected.includes(id),disabled:busy||selected.length>=6&&!selected.includes(id),'data-peak-lift':id,onChange:e=>setIds(old=>e.target.checked?[...old,id]:old.filter(x=>x!==id))}),planExerciseName(plan,id)))),
            action('Review peak event',undefined,busy||!valid,'tonal',{type:'submit'})),
        saved&&calendar.mode==='flexible'&&h(PeakEventForecast,{view,busy,onForecast}),
        saved?.kind==='strength_test'&&h(PeakStrengthTestPanel,{view,busy,onTest}),
        saved&&action('Review clearing peak event',()=>onReview({kind:'peak_event',peakEvent:{action:'clear'}}),busy,'text'));
}
// Compress only consecutive identical, non-omitted working targets. Keep
// every exact issued row mounted, and allow one action to expand all rows.
function ScheduledReviewSetList({preview,scheduledSession,busy}){
    const [expanded,setExpanded]=useState(false);
    const groups=preview.rows.reduce((groups,row)=>{
        const last=groups.at(-1);
        if(last?.slotId===row.identity.slotId)last.rows.push(row);
        else groups.push({slotId:row.identity.slotId,rows:[row]});
        return groups;
    },[]);
    const visits=groups.map(group=>{
        const runs=[];
        group.rows.forEach((row,index)=>{
            const previous=runs.at(-1),eligible=row.kind==='working'&&!row.omissionReason;
            const exact=JSON.stringify([row.kind,row.target]);
            if(eligible&&previous?.eligible&&previous.exact===exact)previous.rows.push({row,index});
            else runs.push({eligible,exact,rows:[{row,index}]});
        });
        return {...group,runs};
    });
    const hasRepeated=visits.some(g=>g.runs.some(run=>run.rows.length>1));
    return h('div',{className:'wpb-scheduled-review-sets','data-scheduled-review-sets':true,'data-preview-expanded':expanded?'true':'false'},
        h('div',{className:'wpb-scheduled-review-set-heading'},h('h3',null,'Working sets'),
            hasRepeated&&action(expanded?'Group identical sets':'Show individual sets',()=>setExpanded(x=>!x),busy,'text',{'data-preview-expand-sets':true,'aria-expanded':expanded})),
        visits.map(group=>{
            const first=group.rows[0],name=preview.issuance.exercises.find(e=>e.identity.slotId===group.slotId)?.customCatalog?.entry.name??exerciseName(first.identity.exerciseId);
            return h('div',{key:first.id,className:'wpb-scheduled-review-exercise','data-scheduled-review-slot':group.slotId},
                h('h4',null,name),
                group.runs.flatMap(run=>run.rows.map(({row,index},i)=>{
                    const mode=bodyweightBandsMovementMode(EXERCISES.find(e=>e.id===row.identity.exerciseId));
                    const bodyweight=row.target.load===0&&scheduledSession.exercises.some(e=>e.slotId===row.identity.slotId&&e.prescription.loadingMode==='bodyweight');
                    const count=!expanded&&i===0?run.rows.length:1,end=index+count;
                    const indexText=count>1?(index+1)+'–'+end:String(index+1);
                    return h('p',{key:row.id,'data-preview-row':row.id,'data-preview-group-count':count,hidden:!expanded&&i>0,
                        ...(row.omissionReason==='TIME_LIMIT'?{'data-preview-omitted':true}:{}),...(bodyweight?{'data-preview-bodyweight':true}:mode==='external_load'?{'data-preview-band-nominal':true}:{})},
                        h('span',{className:'wpb-scheduled-review-set-index','aria-label':count>1?'Sets '+(index+1)+' through '+end:'Set '+(index+1)},indexText),
                        h('span',null,h('span',{className:'wpb-m3-visually-hidden'},name+' · '),
                            (bodyweight?'Bodyweight (0 added '+row.target.unit+') · '+row.target.reps+' reps · '+(row.target.rir===null?'RIR not set':row.target.rir+' RIR'):
                            (mode==='external_load'?row.target.load+' '+row.target.unit+' nominal resistance · '+row.target.reps+' reps · '+(row.target.rir===null?'RIR not set':row.target.rir+' RIR'):target(row.target)))+(row.omissionReason==='TIME_LIMIT'?' · Omitted for time':'')));
                })));
        }));
}
function WaveRestorationConsent({preview,plan,busy,onStart}){
    const [accepted,setAccepted]=useState(false),reviews=preview.waveRestorationReviews;
    const isPostPeak=r=>['RESTORE_PRE_PEAK_STRENGTH_CAPACITY','RESTORE_PRE_PEAK_ACCESSORY_BASELINE'].includes(r.reason);
    const postPeak=reviews.some(isPostPeak),crossCycle=reviews.some(r=>r.crossPlan),ordinaryRecovery=reviews.some(r=>r.ordinaryRecovery===true);
    const describe=(sets,unit)=>{
        const groups=[];
        for(const t of sets){
            const key=JSON.stringify([t.load,t.reps,t.rir]),last=groups.at(-1);
            if(last?.key===key)last.count++;else groups.push({key,count:1,t});
        }
        return groups.map(({count,t})=>count+' × '+t.reps+' at '+t.load+' '+unit+' · '+t.rir+' RIR').join('; ');
    };
    return h('div',{className:'wpb-wave-restoration','data-wave-restoration-consent':true},
        h('h3',null,'Return to regular training weights'),
        h('p',{className:'wpb-rewrite-support'},postPeak?'Compare your lighter peak-week sets with the targets for your next workout.':'Compare your lighter recovery-week sets with the targets for your next workout.'),
        reviews.map(r=>{
            const names=preview.waveRestorationLabels?.[r.slotId];
            return h('div',{key:r.slotId,className:'wpb-wave-restoration-row','data-wave-restoration-slot':r.slotId},
                h('strong',null,planExerciseName(plan,r.identity.exerciseId)),
                h('p',{className:'wpb-rewrite-support','data-wave-restoration-equipment':r.identity.equipmentInstanceId,'data-wave-restoration-gym':r.identity.gymId},
                    names?[names.gym,names.equipment,r.identity.attachmentId==='none'?null:label(r.identity.attachmentId)].filter(Boolean).join(' · '):'Same verified equipment'),
                r.crossPlan&&h('p',{className:'wpb-rewrite-support','data-restoration-source-plan':r.crossPlan.sourcePlanId,'data-restoration-destination-plan':r.crossPlan.destinationPlanId},
                    'From '+names?.sourcePlan+' → '+names?.destinationPlan+' · verified prior cycle'),
                h('div',{className:'wpb-wave-restoration-comparison','aria-label':'Workout weight comparison','data-wave-restoration-comparison':r.slotId},
                    h('div',{className:'wpb-wave-restoration-before'},
                        h('h4',null,isPostPeak(r)?'Peak week':'Recovery week'),
                        h('p',{'data-wave-restoration-previous':true},describe(r.recovery.sets,r.unit))),
                    h('div',{className:'wpb-wave-restoration-after'},
                        h('h4',null,'Next workout'),
                        h('p',{className:'wpb-wave-restoration-target','data-wave-restoration-summary':true},describe(r.targets,r.unit)))),
                h('details',null,h(UiSummary,{variant:'disclosure'},'Source workouts and exact sets'),
                    ...[['Productive workout',r.productive],[isPostPeak(r)?'Peak taper workout':'Recovery workout',r.recovery]].map(([title,e])=>h('details',{key:e.receiptId},
                        h(UiSummary,{variant:'inline-disclosure','data-wave-restoration-source':e.receiptId},title+' · '+new Date(e.completedAt).toLocaleDateString()),
                        h('ol',null,e.sets.map(t=>h('li',{key:t.position},t.load+' '+r.unit+' × '+t.reps+' · '+t.rir+' RIR'))))),
                    h('p',null,'Reviewed working targets'),
                    h('ol',null,r.targets.map((t,i)=>h('li',{key:i,'data-wave-restoration-load':t.load},t.load+' '+r.unit+' × '+t.reps+' · '+t.rir+' RIR'))),
                    h('p',{className:'wpb-rewrite-support'},'Equipment identity: '+r.identity.gymId+' · '+r.identity.equipmentInstanceId+' · '+r.identity.attachmentId)));
        }),
        h('label',{className:'wpb-wave-restoration-approval'},h(UiField,{type:'checkbox',checked:accepted,disabled:busy,'data-wave-restoration-acknowledgement':true,onChange:e=>setAccepted(e.target.checked)}),
            crossCycle?'I approve these reviewed targets from my previous cycle.':postPeak?'I approve these reviewed post-peak targets.':ordinaryRecovery?'I approve these reviewed productive loads after recovery.':'I approve these reviewed accessory targets.'),
        preview.request.peakEvent?h(PeakStartConsent,{preview,plan,busy:busy||!accepted,onStart:consent=>onStart({...consent,waveRestorationAccepted:true,waveRestorationReviews:reviews})}):
            action('Start reviewed workout',()=>onStart({waveRestorationAccepted:true,waveRestorationReviews:reviews}),busy||!accepted,'primary'));
}
function PeakStartConsent({preview,plan,busy,onStart}){
    const [accepted,setAccepted]=useState(false),review=preview.request.peakEvent?.review;
    return h('div',{'data-peak-start-consent':true},
        h(PeakEventAssessment,{assessment:review,plan}),
        h('p',{role:'status'},'Starting this workout conflicts with the reviewed event timing. Consider moving the workout or event instead.'),
        h('label',null,h(UiField,{type:'checkbox',checked:accepted,disabled:busy,'data-peak-start-acknowledgement':true,onChange:e=>setAccepted(e.target.checked)}),'I understand the timing conflict and choose to perform the reviewed workout.'),
        action('Start reviewed workout',()=>onStart({peakEventAccepted:true,peakEventReview:review}),busy||!accepted,'primary'));
}
function ReadinessStartConsent({preview,plan,busy,onStart}){
    const review=preview.issuance.readiness;
    const required=preview.request.readiness?.accepted===true;
    const [accepted,setAccepted]=useState(false);
    const slotName=id=>planExerciseName(plan,preview.issuance.exercises.find(e=>e.identity.slotId===id)?.identity.exerciseId??id);
    const finish=consent=>onStart({...consent,...(required?{readinessAccepted:accepted,readinessReview:preview.request.readiness.review}:{})});
    const disabled=busy||(required&&!accepted);
    const signalText=s=>{
        switch(s.kind){
            case 'recent_discomfort':return 'Recent discomfort in overlapping work: '+s.affectedSlotIds.map(slotName).join(', ')+'.';
            case 'recent_overlapping_hard_work':return s.hardSets+' recent hard sets overlap '+slotName(s.slotId)+'.';
            case 'combined_stress_budget':return label(s.dimension)+' combined workload exceeds its configured review threshold.';
            case 'combined_muscle_workload':return label(s.muscle)+' combined '+s.creditKind+' sets exceed the configured review threshold.';
            case 'unreplayed_recent_history':return s.count+' recent training receipts could not be matched to replayed workouts.';
            default:return 'A training evidence review is needed.';
        }
    };
    return h('div',{'data-session-readiness-review':true},
        h('h3',null,'Recent training and readiness'),
        h('p',{className:'wpb-rewrite-support'},'Based on recorded training and configured workload thresholds, not a physiological recovery score. No loads or sets are changed by this review.'),
        preview.issuance.shortSession&&h('p',null,'Planned workload below describes the full prescribed session, before time-limit omissions.'),
        !review.historyComplete&&h('p',{role:'status'},'Some recent training could not be verified. The available evidence may be incomplete.'),
        h('p',{'data-readiness-workout-count':review.reviewedWorkoutIds.length},review.reviewedWorkoutIds.length+' verified recent workouts reviewed.'),
        (review.muscleWorkload??[]).map(m=>h('p',{key:m.id,'data-readiness-muscle':m.id},
            label(m.muscle)+' · '+m.kind+' sets: '+m.recentMilliSets/1000+' recent + '+m.plannedMilliSets/1000+' planned = '+m.combinedMilliSets/1000+' combined; review threshold '+m.maximumMilliSets/1000+'.')),
        h('details',null,h(UiSummary,{variant:'disclosure'},'Workload estimates and review thresholds'),
            review.stress.map(m=>h('p',{key:m.dimension},label(m.dimension)+' · '+m.hours+' hours: '+m.recentPoints+' recent + '+m.plannedPoints+' planned = '+m.combinedPoints+' points; threshold '+m.maximumPoints+'.'))),
        review.signals.length?h('ul',null,review.signals.map((s,i)=>h('li',{key:i,'data-readiness-signal':s.kind},signalText(s)))):h('p',null,'No specific readiness signal in the reviewed evidence.'),
        required&&h('label',null,h(UiField,{type:'checkbox',checked:accepted,disabled:busy,'data-readiness-start-acknowledgement':true,onChange:e=>setAccepted(e.target.checked)}),'I reviewed the recent training evidence and choose to perform the prescribed workout.'),
        preview.waveRestorationReviews?.length?h(WaveRestorationConsent,{preview,plan,busy:disabled,onStart:finish}):
            preview.request.peakEvent?h(PeakStartConsent,{preview,plan,busy:disabled,onStart:finish}):
            action('Start reviewed workout',()=>finish({}),disabled,'primary'));
}
function ScheduleSettings({view,busy,onReview}){
    const calendar=view.calendar,plan=view.plan;
    const dayIds=[...new Set(plan.calendar.entries.filter(e=>e.status==='planned').map(e=>e.dayId))];
    const [mode,setMode]=useState(calendar.mode);
    const [anchor,setAnchor]=useState(calendar.today);
    const [offsets,setOffsets]=useState(()=>Object.fromEntries((plan.calendar.patterns??[]).map(p=>[p.dayId,p.offset])));
    const [date,setDate]=useState(calendar.next?.date??calendar.today);
    const [horizon,setHorizon]=useState(14),[available,setAvailable]=useState([]);
    const horizonEnd=addCalendarDays(calendar.today,horizon-1);
    const days=Array.from({length:horizon},(_,i)=>addCalendarDays(calendar.today,i));
    const selected=available.filter(d=>days.includes(d));
    return h('div',null,
        h('form',{onSubmit:e=>{
            e.preventDefault();
            onReview({kind:'calendar',calendar:{action:'set_mode',mode,...(mode==='strict'?
                {anchorDate:anchor,patterns:dayIds.map(dayId=>({dayId,offset:Number(offsets[dayId])}))}:{})}});
        }},
        h('p',null,'Current schedule: '+label(calendar.mode)),
        h('div',null,['flexible','strict'].map(m=>h(UiChoice,{key:m,selected:mode===m,disabled:busy,onClick:()=>setMode(m)},label(m)))),
        mode==='strict'&&mode!==calendar.mode&&h('div',null,
            h('label',null,'Start of next training week',h(UiField,{type:'date',required:true,value:anchor,
                min:calendar.today,disabled:busy,onChange:e=>setAnchor(e.target.value)})),
            dayIds.map(id=>h('label',{key:id},label(id),h(UiField,{as:'select',required:true,value:offsets[id]??'',disabled:busy,
                onChange:e=>setOffsets(old=>({...old,[id]:Number(e.target.value)}))},
                h('option',{value:'',disabled:true},'Choose day offset'),
                [0,1,2,3,4,5,6].map(n=>h('option',{key:n,value:n},n===0?'Start date':'Start date + '+n+' days')))))),
        action('Review schedule mode',undefined,busy||mode===calendar.mode||mode==='strict'&&
            (!dayIds.length||dayIds.some(id=>offsets[id]===undefined)),'primary',{type:'submit'})),
        calendar.mode==='strict'&&calendar.next?.status==='planned'&&h('form',{onSubmit:e=>{
            e.preventDefault();onReview({kind:'calendar',calendar:{action:'shift_remaining',sessionId:calendar.next.id,date}});
        }},
            h('label',null,'Move next workout and remaining schedule',h(UiField,{type:'date',required:true,min:calendar.today,
                value:date,disabled:busy,onChange:e=>setDate(e.target.value)})),
            action('Review reschedule',undefined,busy,'tonal',{type:'submit'})),
        h(IndividualScheduleEditor,{view,busy,onReview}),
        h(ScheduleCorrectionHistory,{plan}),
        calendar.mode==='strict'&&calendar.next?.status==='planned'&&h('details',null,
            h('summary',null,'Train on available dates'),
            h('p',null,'Choose dates you can train. The review keeps the existing workout order and spacing. Sessions after your selected horizon are provisional.'),
            h('label',null,'Availability window',h(UiField,{as:'select',value:horizon,disabled:busy,onChange:e=>setHorizon(Number(e.target.value))},
                [7,14,28].map(n=>h('option',{key:n,value:n},n+' days')))),
            h('div',{className:'wpb-rewrite-availability'},days.map(d=>h('label',{key:d},h(UiField,{
                type:'checkbox',checked:selected.includes(d),disabled:busy,onChange:e=>setAvailable(old=>
                    e.target.checked?[...new Set([...old,d])]:old.filter(x=>x!==d))}),d))),
            action('Review available dates',()=>onReview({kind:'calendar',calendar:{action:'redistribute_available',
                sessionId:calendar.next.id,horizonEnd,availableDates:selected}}),busy||!selected.length,'tonal')));
}

function ArchivedRestartReview({busy,onReview}){
    const [rir,setRir]=useState(''),[reviewAdvanced,setReviewAdvanced]=useState(false);
    return h('div',null,
        h('p',null,'Restart the complete original archived plan from Week 1, including blocks already trained before migration. This creates a separate plan with flexible scheduling. It does not include later optimizations, old workouts or old skips.'),
        h('label',null,'Archived engine RIR ranges',h(UiField,{as:'select',value:rir,disabled:busy,onChange:e=>setRir(e.target.value)},
            h('option',{value:''},'Choose how to resolve RIR ranges'),
            h('option',{value:'upper'},'Upper RIR (more conservative)'),h('option',{value:'lower'},'Lower RIR'),
            h('option',{value:'exact_only'},'Exact values only'))),
        h('label',null,h('input',{type:'checkbox',checked:reviewAdvanced,disabled:busy,onChange:e=>setReviewAdvanced(e.target.checked)}),
            'Review supported archived training techniques and effort profiles for conversion'),
        h('p',null,'Conversions are shown before approval; unsupported combinations remain blocked.'),
        action('Review original Week 1 restart',()=>onReview('restart_archived',{engineRirResolution:rir,reviewAdvanced}),busy||!rir,'tonal'));
}
function MigratedPlanReview({plan,busy,onReview}){
    const [volumeApproach,setVolume]=useState(''),[triceps,setTriceps]=useState(''),[from,setFrom]=useState('');
    const eligible=plan.weeks.filter((w,i)=>w.status==='planned'&&plan.weeks.slice(i).every(x=>x.status==='planned'));
    const index=from?plan.weeks.findIndex(w=>w.id===from):-1;
    const count=index>=0?plan.weeks.length-index:plan.weeks.filter(w=>w.status==='planned').length;
    return h('div',{'data-migrated-reconstruction':true},
        h('p',null,'Review your saved program with the replacement engine. The archived athlete intent, training split, equipment, strength practice and existing constraints are retained. Only unissued weeks may change.'),
        h('label',null,'Volume approach',h(UiField,{as:'select',value:volumeApproach,disabled:busy,onChange:e=>setVolume(e.target.value)},
            h('option',{value:''},'Choose your volume preference'),
            ['minimalist','balanced','high_volume'].map(v=>h('option',{key:v,value:v},label(v))))),
        h('label',null,'Allow triceps on lower days',h(UiField,{as:'select',value:triceps,disabled:busy,onChange:e=>setTriceps(e.target.value)},
            h('option',{value:''},'Choose your preference'),h('option',{value:'yes'},'Yes'),h('option',{value:'no'},'No'))),
        h('label',null,'Review scope',h(UiField,{as:'select','data-migrated-reconstruction-start-week':true,value:from,disabled:busy||!eligible.length,onChange:e=>setFrom(e.target.value)},
            h('option',{value:''},'All unissued weeks'),eligible.map(w=>h('option',{key:w.id,value:w.id},'From Week '+w.absoluteWeek+' · '+phaseTitle(w.phase))))),
        h('p',{'data-migrated-reconstruction-count':count},count+' weeks to review · '+(plan.weeks.length-count)+' weeks unchanged'),
        h('p',null,'Your existing direct, fractional and regional work is a minimum during this upgrade. Reference targets guide improvement. Existing audited work above a provisional maximum can be retained, but that muscle dose cannot increase further.'),
        h('p',null,'The original program is not changed unless an audited proposal passes and you approve it. Unsupported or incompatible mappings are reported, not guessed.'),
        ['optimize','refresh'].map(operation=>action('Review '+label(operation),()=>onReview(operation,{
            volumeApproach,allowTricepsOnLower:triceps==='yes'},from||undefined),busy||!count||!volumeApproach||!triceps,'tonal',{key:operation})));
}
const DEFAULT_BUILDER_CHOICES={name:'',operation:'create_program',preset:'auto_coach',goal:'manual',experience:'intermediate',
    volumeApproach:'balanced',split:'upper_lower',count:4,minutes:90,barbellCap:2,equipment:[...DEFAULT_BUILDER_EQUIPMENT],
    musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:true,automaticPairing:'none',
    liveAdjustmentEnabled:false,adaptiveRestEnabled:false,scheduleMode:'flexible',scheduleAnchor:'',scheduleOffsets:{},
    strengthStyle:'top_backoff',phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:[],personalExerciseIds:[]};
const DEFAULT_BUILDER_LIFT={dayId:'d1',exerciseId:'',sets:3,role:'primary_strength'};
const CREATION_OPERATIONS=['create_program','create_cycle','create_continuous'];
const BUILDER_STAGES=['Direction','Schedule','Equipment','Priorities & preferences','Strength lifts','Training blocks','Review choices'];
const BUILDER_GROUP_STAGE={'Training direction':0,'Weekly schedule':1,'Available equipment':2,'Training preferences':3,'Muscle priorities':3,'Excluded exercises':3,'Personal exercise preferences':3,'Required strength lifts':4,'Training blocks':5};

// The original PI seed is an identifier only, not an executable prescription.
const GALLERY_STARTERS=Object.freeze({
    'PI-6T66-C60F-ZR00-000F-VP70-RW':{title:'Arnold Split — 6 day',split:'arnold',count:6,experience:'advanced',volumeApproach:'high_volume',minutes:90},
    'PI-6SCM-C60F-ZR00-000E-2970-D0':{title:'PHUL — power & hypertrophy',split:'upper_lower',count:4,experience:'intermediate',volumeApproach:'balanced',minutes:90,phases:[{phase:'mixed_accumulation',weeks:4}],anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},{dayId:'d1',exerciseId:'barbell_row',sets:3,role:'secondary_strength'},{dayId:'d2',exerciseId:'back_squat',sets:3,role:'primary_strength'},{dayId:'d2',exerciseId:'rdl',sets:3,role:'secondary_strength'}]},
    'PI-6S5M-C60F-ZR00-000F-2GC0-4W':{title:'Hybrid Strength + Size',split:'ulppl',count:5,experience:'intermediate',volumeApproach:'balanced',minutes:90,phases:[{phase:'mixed_accumulation',weeks:4}],anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},{dayId:'d2',exerciseId:'back_squat',sets:3,role:'primary_strength'}]},
    'PI-6RP4-C60F-ZR00-000F-3Q60-RM':{title:'Push / Pull / Legs — 6 day',split:'ppl',count:6,experience:'advanced',volumeApproach:'high_volume',minutes:90},
    'PI-6RCM-C60F-ZR00-000E-JF50-4M':{title:'Upper / Lower — 4 day',split:'upper_lower',count:4,experience:'intermediate',volumeApproach:'balanced',minutes:90},
    'PI-6R32-840F-ZR00-000F-WTB0-10':{title:'Full Body — 3 day',split:'full_body',count:3,experience:'novice',volumeApproach:'balanced',minutes:90},
    'PI-B8P4-C680-0000-FWJV-04EE-0AP':{title:'PPL — hamstring emphasis',split:'ppl',count:6,experience:'intermediate',volumeApproach:'balanced',minutes:90,musclePriorities:{hamstrings:'high'}},
    'PI-6RK4-C400-1G00-000F-46K0-JG':{title:'Dumbbell Push / Pull / Legs',split:'ppl',count:3,experience:'intermediate',volumeApproach:'balanced',minutes:90,equipment:['dumbbell','bench','inclinebench']},
    'PI-6R32-C400-0G00-000F-4CG0-S0':{title:'One Pair of Dumbbells',split:'full_body',count:3,experience:'novice',volumeApproach:'balanced',minutes:90,equipment:['dumbbell'],barbellCap:0}
});
// Explain specific unresolved source intent without offering an
// approximate replacement under an original program's name.
const GALLERY_WITHHELD_REASONS=Object.freeze({});
const BANDS_GALLERY_CODE='PI-6R32-C408-0000-000F-AJP0-H4';
const GARAGE_GYM_GALLERY_CODE='PI-6RCM-G601-1R00-000F-THR0-24';
const TWO_DAY_DUMBBELL_GALLERY_CODE='PI-6RAJ-C400-1G00-000F-EW90-4M';
function galleryStarter(entry){
    if(entry.code===TWO_DAY_DUMBBELL_GALLERY_CODE){
        const audit=twoDayDumbbellStarterAudit(EXERCISES);
        if(entry.title!=='Dumbbell Upper / Lower — 2 day'||!audit)return null;
        return {...structuredClone(DEFAULT_BUILDER_CHOICES),name:entry.title,split:'upper_lower',count:2,experience:'novice',
            volumeApproach:'minimalist',minutes:90,equipment:[...TWO_DAY_DUMBBELL_EQUIPMENT],barbellCap:0,allowBodyweight:false,
            excludedExerciseIds:[...audit.excludedExerciseIds]};
    }
    if(entry.code===GARAGE_GYM_GALLERY_CODE){
        const audit=garageGymStarterAudit(EXERCISES);
        if(entry.title!=='Garage Gym'||!audit)return null;
        return {...structuredClone(DEFAULT_BUILDER_CHOICES),name:entry.title,split:'upper_lower',count:4,experience:'intermediate',
            volumeApproach:'balanced',minutes:90,equipment:[...GARAGE_GYM_EQUIPMENT],barbellCap:2,allowBodyweight:true,
            excludedExerciseIds:[...audit.excludedExerciseIds],phases:[{phase:'mixed_accumulation',weeks:4}],
            anchors:[{dayId:'d1',exerciseId:'barbell_row',sets:3,role:'primary_strength'},
                {dayId:'d2',exerciseId:'rdl',sets:3,role:'primary_strength'}]};
    }
    if(entry.code===BANDS_GALLERY_CODE){
        const audit=bodyweightBandsStarterAudit(EXERCISES);
        if(entry.title!=='Bodyweight & Bands'||!audit?.floorBridgeAvailable)return null;
        return {...structuredClone(DEFAULT_BUILDER_CHOICES),name:entry.title,split:'full_body',count:3,experience:'novice',
            volumeApproach:'balanced',minutes:90,equipment:['bands'],barbellCap:0,allowBodyweight:true,
            excludedExerciseIds:[...audit.excludedExerciseIds]};
    }
    const mapping=GALLERY_STARTERS[entry.code];
    if(!mapping||mapping.title!==entry.title)return null;
    const {title,...choices}=mapping;
    return {...structuredClone(DEFAULT_BUILDER_CHOICES),...choices,name:title};
}
function ProgramGallery({busy,protectedDraft,onSelect,onClose}){
    const [entries,setEntries]=useState(null),[error,setError]=useState(false),[query,setQuery]=useState(''),[filter,setFilter]=useState('all');
    const gallerySearchId=useId();
    useEffect(()=>{
        const abort=new AbortController();
        (async()=>{
            try{
                const response=await fetch(new URL('../gallery.json',globalThis.__pursuitRoot?new URL('rewrite-engine/',globalThis.__pursuitRoot):import.meta.url),{signal:abort.signal});
                if(!response.ok)throw Error('gallery unavailable');
                const data=await response.json();
                if(data.version!==1||!Array.isArray(data.programs)||data.programs.length>300||
                    new Set(data.programs.map(e=>e?.code)).size!==data.programs.length||
                    data.programs.some(e=>!e||typeof e.code!=='string'||e.code.length>140000||typeof e.title!=='string'||e.title.length>160||
                        typeof e.note!=='string'||e.note.length>2000||typeof e.author!=='string'||!Array.isArray(e.tags)||e.tags.some(t=>typeof t!=='string')))
                    throw Error('invalid gallery inventory');
                if(!abort.signal.aborted)setEntries(data.programs);
            }catch{if(!abort.signal.aborted)setError(true);}
        })();
        return ()=>abort.abort();
    },[]);
    const shown=(entries??[]).filter(e=>{
        const mapped=!!galleryStarter(e);
        return (filter==='all'||(filter==='supported'?mapped:!mapped))&&
            [e.title,e.note,e.author,...e.tags].join(' ').toLowerCase().includes(query.trim().toLowerCase());
    });
    return h(UiCard,{as:'section',className:'wpb-rewrite-card wpb-rewrite-gallery','data-program-gallery':true},
        h(UiSectionTitle,null,'Program gallery'),
        h('p',{className:'wpb-rewrite-support'},'Find a starter, then customize it for your training.'),
        protectedDraft&&h('p',{role:'status','data-gallery-draft-protected':true},'You already have a plan draft. Resume or explicitly discard it before loading a starter. Your draft will not be replaced.'),
        error?h('p',{role:'status'},'Gallery unavailable. Your plans and draft are unchanged. Close and reopen to try again.'):
        entries===null?h('p',{role:'status'},'Loading gallery…'):
        h('div',null,
            h('div',{className:'wpb-rewrite-gallery-search'},h('label',{htmlFor:gallerySearchId},'Search gallery'),
                h(UiSearchField,{id:gallerySearchId,value:query,disabled:busy,'data-gallery-search':true,onChange:e=>setQuery(e.target.value),onClear:busy?null:()=>setQuery(''),clearLabel:'Clear gallery search'})),
            h('label',null,'Show',h(UiField,{as:'select',value:filter,disabled:busy,'data-gallery-filter':true,onChange:e=>setFilter(e.target.value)},
                h('option',{value:'all'},'All entries'),h('option',{value:'supported'},'Supported starters'),h('option',{value:'legacy'},'Legacy seeds only'))),
            h('div',{className:'wpb-rewrite-gallery-results'},
                h('p',{role:'status','data-gallery-count':entries.length},shown.length+' of '+entries.length+' entries · '+entries.filter(e=>galleryStarter(e)).length+' supported starters'),
                h('details',{'data-gallery-starter-explanation':true},h(UiSummary,{variant:'disclosure'},'How starters work'),
                    h('p',null,'Supported starters open editable choices for a new plan constructed by the current engine. They are not exact copies of the old seed programs. Your draft will not be replaced.'))),
            !shown.length&&h('p',null,'No matching programs.'),
            shown.map(e=>{
                const starter=galleryStarter(e);
                return h('article',{key:e.code,'data-gallery-entry':e.code,'data-gallery-supported':String(!!starter),className:'wpb-rewrite-gallery-entry'},
                    h(UiSectionTitle,{as:'h3'},e.title),h('p',null,e.note),h('p',{className:'wpb-rewrite-support'},'By '+(e.author||'Unknown')+' · '+e.tags.join(' · ')),
                    starter?h('div',null,h('p',{className:'wpb-rewrite-gallery-starter','data-gallery-starter-summary':true},'New starter: '+starter.count+' days/week · '+starter.minutes+' min/workout · '+label(starter.experience)+' · '+label(starter.volumeApproach)+' · '+starter.phases.map(p=>p.weeks+' weeks '+phaseTitle(p.phase)).join(' / ')),
                        e.code==='PI-6S5M-C60F-ZR00-000F-2GC0-4W'&&h('p',{'data-gallery-hybrid':true},'Upper / Lower / Push / Pull / Legs. Required bench press on Day 1 and back squat on Day 2, three working sets each; later days emphasize hypertrophy. This is a new editable mixed-phase starter, not the original seed.'),
                        e.code==='PI-6SCM-C60F-ZR00-000E-2970-D0'&&h('p',{'data-gallery-phul':true},'Upper / Lower / Upper / Lower. Day 1 bench press and barbell row; Day 2 back squat and Romanian deadlift, three working sets each. Days 3 and 4 emphasize hypertrophy. New editable mixed-phase starter, not the original seed.'),
                        starter.equipment.length<DEFAULT_BUILDER_EQUIPMENT.length&&h('p',{'data-gallery-equipment':true},'Equipment: '+starter.equipment.map(label).join(', ')+'. Review availability before creating a plan.'),
                        e.code==='PI-6T66-C60F-ZR00-000F-VP70-RW'&&h('p',{'data-gallery-arnold-setup':true},'New editable advanced, high-volume starter: Chest + Back / Shoulders + Arms / Legs, repeated twice per week. Six distinct sessions, full gym equipment, four hypertrophy weeks. This is not a copy of the original seed.'),
                        e.code===TWO_DAY_DUMBBELL_GALLERY_CODE&&h('p',{'data-gallery-two-day-setup':true},'New editable two-day upper/lower starter with minimalist volume, not the original seed. '+twoDayDumbbellStarterAudit(EXERCISES).setupDisclosure),
                        e.code===GARAGE_GYM_GALLERY_CODE&&h('p',{'data-gallery-garage-setup':true},'New four-day upper/lower starter: barbell row on Day 1, Romanian deadlift on Day 2, later hypertrophy and pull-up work. Not the original seed. '+garageGymStarterAudit(EXERCISES).setupDisclosure),
                        e.code===BANDS_GALLERY_CODE&&h('p',{'data-gallery-bodyweight-bands':true},'New full-body starter using resistance bands and eligible bodyweight movements, not the original seed. '+bodyweightBandsStarterAudit(EXERCISES).setupDisclosure),
                        e.code==='PI-6R32-C400-0G00-000F-4CG0-S0'&&h('p',{'data-gallery-fixed-stock':true},'No bench or rack required. New full-body starter, not the original seed. Confirm your actual dumbbell weight before starting; this does not assume adjustable weights or guarantee one weight suits every exercise.'),
                        Object.keys(starter.musclePriorities).length>0&&h('p',{'data-gallery-focus':true},'Focus: '+Object.keys(starter.musclePriorities).map(label).join(', ')+'. New starter choices; exercise selection and dose are reviewed separately.'),
                        action('Use starter choices',()=>onSelect(e),busy||protectedDraft,'tonal',{'data-gallery-use':e.code})):
                        h('p',{'data-gallery-legacy-disclosure':true},'Original legacy seed — exact reconstruction not supported. '+(GALLERY_WITHHELD_REASONS[e.code]??'')+' No plan will be generated from this code.'),
                    h('details',null,h(UiSummary,{variant:'disclosure'},'Original seed reference'),h('code',null,e.code)));
            })),
        action('Close gallery',onClose,busy,'text',{'data-gallery-close':true}));
}

function BuilderForm({busy,onReview,failedReview,choices:q,setChoices:setQ,lift,setLift,step,setStep,today,personalOptions=[]}){
    const [error,setError]=useState(''),[excludeQuery,setExcludeQuery]=useState(''),[equipmentQuery,setEquipmentQuery]=useState('');
    const stepHeading=useRef(null),focusStep=useRef(false),errorRegion=useRef(null);
    useLayoutEffect(()=>{if(error&&errorRegion.current){errorRegion.current.scrollIntoView({block:'center',behavior:'instant'});errorRegion.current.focus({preventScroll:true});}},[error]);
    const move=next=>{if(!busy&&next!==step){focusStep.current=true;setError('');setStep(next);}};
    useLayoutEffect(()=>{
        const heading=stepHeading.current,panel=heading?.closest('.wpb-rewrite-builder-stage-panel');
        const nav=panel?.querySelector('.wpb-rewrite-builder-stages'),current=nav?.querySelector('[aria-current="step"]');
        // A restored draft may open at a later stage. Reveal only the
        // selected horizontal stage, without scrolling the page or moving
        // keyboard focus during the initial restoration.
        if(nav&&current){
            const n=nav.getBoundingClientRect(),c=current.getBoundingClientRect();
            if(c.left<n.left)nav.scrollLeft+=c.left-n.left-4;
            else if(c.right>n.right)nav.scrollLeft+=c.right-n.right+4;
        }
        if(!focusStep.current)return;
        focusStep.current=false;
        heading?.focus({preventScroll:true});
        panel?.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
    },[step]);
    const update=(k,value)=>setQ(old=>({...old,[k]:value}));
    const choose=(title,value,options,onChange)=>h('label',null,title,h(UiField,{as:'select',value,disabled:busy,
        onChange:e=>onChange(e.target.value)},options.map(o=>h('option',{key:o.value,value:o.value},o.label))));
    const values=xs=>xs.map(value=>({value,label:label(value)}));
    const num=(title,value,min,max,onChange)=>h('label',null,title,h(UiField,{type:'number',min,max,step:1,required:true,
        value,disabled:busy,onChange:e=>onChange(e.target.value===''?'':Number(e.target.value))}));
    const toggle=(title,key,description)=>h('div',{key,className:'wpb-builder-policy-toggle','data-builder-policy':key},
        h('label',null,h(UiField,{type:'checkbox',checked:q[key],disabled:busy,'aria-describedby':description?'builder-policy-'+key:undefined,
            onChange:e=>key==='allowSupersets'&&!e.target.checked?setQ(old=>({...old,allowSupersets:false,automaticPairing:old.automaticPairing==='superset'?'none':old.automaticPairing})):update(key,e.target.checked)}),title),
        description&&h('small',{id:'builder-policy-'+key,className:'wpb-builder-policy-description'},description));
    const days=builderDays(q.split,q.count,q.customDayIntents);
    const currentRequest=normalizeBuilderChoices(q);
    const currentRefusal=failedReview?.key===JSON.stringify(currentRequest)?failedReview:null;
    const failure=currentRefusal?.report??null,refusal=currentRefusal?.refusal??null;
    const unassigned=unresolvedBuilderAnchors(q);
    const setSplit=split=>setQ(old=>editBuilderTopology(old,split,BUILDER_SPLITS[split].includes(old.count)?old.count:BUILDER_SPLITS[split][0]));
    const setOperation=operation=>setQ(old=>({...old,operation,goal:operation==='create_continuous'?old.goal:'manual',phases:operation==='create_program'?old.phases.slice(0,1):old.phases}));
    const strategy=coachPhaseOptions().find(x=>x.goal===q.goal);
    const rotation=q.operation==='create_continuous'&&!!strategy;
    const setGoal=goal=>setQ(old=>{
        const chosen=coachPhaseOptions().find(x=>x.goal===goal);
        return {...old,goal,phases:chosen?chosen.phases.map(p=>({phase:p.phase,
            weeks:p.phase==='peak'?3:p.phase==='hypertrophy_accumulation'?6:4})):old.phases};
    });
    const phaseChange=(i,k,v)=>setQ(old=>({...old,phases:old.phases.map((p,j)=>i===j?{...p,[k]:v}:p)}));
    const moveDraftBlock=(index,direction)=>setQ(old=>{
        const other=index+direction;
        // Authored per-block percentage stages have explicit succession
        // constraints. Do not reorder their meaning behind the athlete.
        if(rotation||old.operation==='create_program'||old.anchors.some(a=>a.percentageStages)||
            other<0||other>=old.phases.length)return old;
        const phases=[...old.phases];[phases[index],phases[other]]=[phases[other],phases[index]];
        return {...old,phases};
    });
    const lifts=EXERCISES.filter(e=>e.flags?.compound&&!e.flags?.bodyweight&&!q.excludedExerciseIds.includes(e.id)).map(e=>({value:e.id,label:e.name??label(e.id)}));
    // Named lift groups are shortcuts into the exact existing exposure
    // editor, not guessed placement or new progression prescriptions.
    const strengthGroups=[
        {name:'Bench press',ids:['barbell_bench','paused_bench','incline_smith','incline_db_press']},
        {name:'Squat',ids:['back_squat']},
        {name:'Deadlift',ids:['conventional_deadlift']},
        {name:'Overhead press',ids:['barbell_ohp']}
    ];
    const percentageOption=builderPercentageOption(lift.percentage);
    const selectedLift=EXERCISES.find(e=>e.id===lift.exerciseId);
    const group=(title,children)=>h('fieldset',{className:'wpb-rewrite-builder-group',hidden:BUILDER_GROUP_STAGE[title]!==step,
        style:BUILDER_GROUP_STAGE[title]!==step?{display:'none'}:undefined},h('legend',null,title),...children);
    const grid=(...children)=>h('div',{className:'wpb-rewrite-field-grid'},...children);
    return h('form',{className:'wpb-rewrite-builder','data-builder-step':step,noValidate:true,onSubmit:e=>{
        e.preventDefault();if(step<BUILDER_STAGES.length-1){move(step+1);return;}
        const normalized=normalizeBuilderChoices(q);
        if(normalized.status!=='builder_ready'){
            const message=!q.name.trim()?'Enter a plan name in Direction.':
                unassigned.length?'Reassign the '+unassigned.length+' required lift exposures in Strength lifts. No lifts were removed.':
                !Number.isInteger(q.minutes)||q.minutes<20||q.minutes>240?'Choose 20–240 minutes per workout in Schedule.':
                !Number.isInteger(q.barbellCap)||q.barbellCap<0||q.barbellCap>12?'Choose 0–12 barbell exercises per day in Schedule.':
                !q.equipment.length?'Select available equipment in Equipment.':
                q.phases.some(p=>!Number.isInteger(p.weeks)||p.weeks<1||p.weeks>104)||q.phases.reduce((n,p)=>n+p.weeks,0)>104?'Choose valid block lengths totaling no more than 104 weeks in Training blocks.':
                ({PHUL_POWER_DAYS_REQUIRED:'For PHUL, use mixed accumulation and a primary strength lift on each of the first two days. Keep days three and four for hypertrophy.',PHAT_POWER_DAYS_REQUIRED:'For PHAT, use mixed accumulation and a primary strength lift on each of the first two days. Keep days three through five for hypertrophy. Review Strength lifts.',BEGINNER_LINKED_WAVE_REQUIRED:'Beginner Main-Lift Waves requires four-week strength blocks, with one main lift and one linked First Set Last lift each day. Review the linked exposures and training blocks.',TEXAS_LINKED_DAYS_REQUIRED:'Texas Method uses one-week strength blocks with squat and bench volume, recovery and intensity exposures on three separate days. Review the linked lifts and training blocks.',MAIN_LIFT_WAVE_REQUIRED:'Main-Lift Waves requires four strength weeks and one reviewed 5/3/1 main lift per day: overhead press, deadlift, bench and squat. Review Strength lifts and Training blocks; excluded lifts are never added to a saved plan.',REVIEWED_STRENGTH_ANCHORS_REQUIRED:'Add a primary strength lift in Strength lifts.',AUTO_ROTATION_REQUIRES_TWO_WEEK_PEAK:'Auto Coach needs a peak of at least two weeks. Edit Training blocks.',REVIEWED_PHASE_STRATEGY_REQUIRED:'Check the selected goal and its permitted phase lengths.',INVALID_LIFT_SELECTION:'Check the required lifts, working sets and training days in Strength lifts.',BUILDER_PERCENTAGE_FINITE_PLAN_REQUIRED:'Percentage loading currently requires a finite program or cycle. Your authored choices are retained.',BUILDER_PERCENTAGE_EQUIPMENT_REQUIRED:'Select barbell equipment in Equipment for the percentage lift.',BUILDER_PERCENTAGE_SPEC_REQUIRED:'Check the authored lift protocol and its required exposure role.',BUILDER_PERCENTAGE_DOSE_REQUIRED:'Use the exact working-set count required by the selected protocol.',BUILDER_LINKED_PERCENTAGE_GROUP_REQUIRED:'For the same lift, add both Beginner main and FSL exposures on distinct days, or all three Texas volume, recovery and intensity exposures in that training order. Your draft is retained.',BUILDER_GZCLP_STAGE_SEQUENCE_REQUIRED:'Review the explicit GZCLP stages. Use one stage per saved block, start at stage 1, and only hold, advance one stage, or reset from stage 3 to stage 1.',BUILDER_PERCENTAGE_PHASE_REQUIRED:'Every selected block must match the percentage protocol’s supported phase and duration. Edit the blocks or remove that exposure.',REQUIRED_LIFT_EXCLUDED:'A required lift is excluded. Review lift selections and exclusions.',BUILDER_STRICT_DATES_REQUIRED:'Choose a valid first training week date in Schedule.',BUILDER_STRICT_ORDER_REQUIRED:'Assign each training day a different, increasing offset in Schedule.',PERSONAL_EXERCISE_BUILDER_SCOPE_REQUIRED:'Choose a productive block. Continuous personal exercises require one block, a manual or hypertrophy phase strategy and no automatic pairing.'}[normalized.reason]??'Review your choices: '+label(normalized.reason));
            // Route the user to the relevant existing stage without changing any draft choices.
            const correctionStage=BUILDER_STAGES.slice(0,-1).findIndex(stage=>message.includes(stage));
            setError({message,stage:correctionStage<0?null:correctionStage});return;
        }
        if(normalized.calendar.mode==='strict'&&today&&normalized.calendar.anchorDate<today){setError({message:'Choose a start date on or after today in Schedule.',stage:1});return;}
        setError('');onReview(normalized);
    }},
        h('div',{className:'wpb-rewrite-builder-stage-panel'},
            h('div',{className:'wpb-rewrite-builder-stage-context'},
                h('span',null,'Step '+(step+1)+' of '+BUILDER_STAGES.length),
                h('span',null,'Draft · not saved')),
            h('nav',{'aria-label':'Plan creation stages',className:'wpb-rewrite-builder-stages'},BUILDER_STAGES.map((name,index)=>
                h(UiAction,{key:name,type:'button',variant:step===index?'primary':'text',disabled:busy,onClick:()=>move(index),
                    'aria-label':'Step '+(index+1)+' of '+BUILDER_STAGES.length+': '+name,
                    'aria-current':step===index?'step':undefined,'data-builder-go-to':index},
                    h('span',{className:'wpb-rewrite-stage-number','aria-hidden':true},index+1),
                    h('span',{className:'wpb-rewrite-stage-name','aria-hidden':true},name)))),
            h(UiSectionTitle,{as:'h3',ref:stepHeading,tabIndex:-1},BUILDER_STAGES[step]),
            h('p',{className:'wpb-rewrite-support'},[
                'Choose what you want to train for.',
                'Choose your weekly split, training days and session length.',
                'Select the equipment you can actually use.',
                'Set muscle priorities and training options.',
                'Choose required strength lifts and their placements.',
                'Review your training blocks and their lengths.',
                'Check your choices before creating your plan.'
            ][step])),
        error&&h('div',{className:'wpb-rewrite-builder-correction','data-builder-correction':true,ref:errorRegion,tabIndex:-1},
            h('p',{role:'status'},error.message),
            error.stage!==null&&action('Edit '+BUILDER_STAGES[error.stage],()=>move(error.stage),busy,'tonal',{type:'button','data-builder-correction-stage':error.stage})),
        group('Training direction',[
        h('label',null,'Plan name',h(UiField,{required:true,maxLength:80,value:q.name,disabled:busy,onChange:e=>update('name',e.target.value)})),
        h('div',{className:'wpb-rewrite-builder-mode-group',role:'radiogroup','aria-label':'Training mode','data-builder-mode-choices':true},
            h('h4',null,'What kind of program?'),
            [{value:'create_program',title:'Program',detail:'A single structured training block.'},
             {value:'create_cycle',title:'Training cycle',detail:'A sequence of distinct training phases.'},
             {value:'create_continuous',title:'Continuous training',detail:'Review future blocks using completed training evidence.'}].map(o=>
                h('label',{key:o.value,className:'wpb-rewrite-mode-choice','data-selected':q.operation===o.value?'true':'false'},
                    h(UiField,{type:'radio',name:'builder-training-mode',value:o.value,checked:q.operation===o.value,disabled:busy,
                        'data-builder-mode-choice':o.value,onChange:e=>{if(e.target.checked)setOperation(o.value);}}),
                    h('span',null,h('strong',null,o.title),h('small',null,o.detail))))),
        q.operation==='create_continuous'&&h('div',{className:'wpb-rewrite-coach-choice'},
            choose('Coaching mode',q.preset,values(['guided','auto_coach']),v=>update('preset',v)),
            h('p',null,q.preset==='auto_coach'?'Auto Coach proposes evidence-based progression, recovery and future programming within your permissions. You review changes before applying.':'Guided keeps you in control of future blocks and reviews the available evidence before proposing continuation.')),
        q.operation==='create_continuous'&&choose('Training goal',q.goal,[{value:'manual',label:'Custom / maintain structure'},...values(coachPhaseOptions().map(x=>x.goal))],setGoal),
        rotation&&h('p',null,'Review this rotation and its phase lengths. Future progression requires completed training evidence and approval.'),
        grid(choose('Experience',q.experience,values(['novice','intermediate','advanced']),v=>update('experience',v)),
        choose('Volume approach',q.volumeApproach,values(['minimalist','balanced','high_volume']),v=>update('volumeApproach',v)))]),
        group('Weekly schedule',[
        grid(
        choose('Weekly split',q.split,Object.keys(BUILDER_SPLITS).map(value=>({value,label:publicSplitName(value)})),setSplit),
        choose('Days per week',q.count,BUILDER_SPLITS[q.split].map(n=>({value:n,label:String(n)})),v=>setQ(old=>editBuilderTopology(old,old.split,Number(v))))),
        q.anchors.length>0&&h('p',{className:'wpb-rewrite-support'},'Your '+q.anchors.length+' required lift exposures remain assigned to their saved day numbers. Check their placement under Strength lifts after changing your schedule.'),
        unassigned.length>0&&h('p',{role:'status','data-builder-unassigned-lifts':true},unassigned.length+' required lift exposures need a new training day. None have been removed.'),
        q.split==='custom'?h('div',{className:'wpb-rewrite-field-grid','data-builder-custom-days':true},
            days.map((d,i)=>h('label',{key:d.id},'Day '+(i+1)+' training focus',
                h(UiField,{as:'select',value:d.intent,disabled:busy,'data-builder-custom-intent':d.id,onChange:event=>setQ(old=>({
                    ...old,customDayIntents:old.customDayIntents.map((intent,j)=>j===i?event.target.value:intent)}))},
                    CUSTOM_DAY_INTENTS.map(intent=>h('option',{key:intent,value:intent},label(intent))))))):
            h('div',{className:'wpb-rewrite-day-sequence','aria-label':'Weekly workout order'},days.map((d,i)=>h('div',{key:d.id},h('small',null,'Day '+(i+1)),h('strong',null,label(d.intent))))),
        grid(num('Maximum minutes per workout',q.minutes,20,240,v=>update('minutes',v)),
        num('Maximum barbell exercises per day',q.barbellCap,0,12,v=>update('barbellCap',v))),
        choose('Scheduling mode',q.scheduleMode??'flexible',[{value:'flexible',label:'Flexible · train on available days'},{value:'strict',label:'Strict · repeat selected dates'}],v=>update('scheduleMode',v)),
        (q.scheduleMode??'flexible')==='strict'&&h('div',{'data-builder-strict-schedule':true},
            h('p',null,'Choose the first training week and assign days in your existing training order. No alternating weeks or automatic missed-work catch-up.'),
            h('label',null,'First training week',h(UiField,{type:'date',value:q.scheduleAnchor??'',min:today,required:true,disabled:busy,onChange:e=>update('scheduleAnchor',e.target.value)})),
            h('div',{className:'wpb-rewrite-field-grid'},days.map((d,i)=>h('label',{key:d.id},'Day '+(i+1)+' date offset',
                h(UiField,{as:'select',value:q.scheduleOffsets?.[d.id]??'',required:true,disabled:busy,onChange:e=>setQ(old=>{
                    const scheduleOffsets={...(old.scheduleOffsets??{})};if(e.target.value==='')delete scheduleOffsets[d.id];else scheduleOffsets[d.id]=Number(e.target.value);return {...old,scheduleOffsets};
                })},h('option',{value:''},'Select a day'),[0,1,2,3,4,5,6].map(n=>h('option',{key:n,value:n},q.scheduleAnchor&&addCalendarDays(q.scheduleAnchor,n)?addCalendarDays(q.scheduleAnchor,n):n===0?'First date':'First date + '+n+' days')))))))]),
        group('Available equipment',[
        h('p',{className:'wpb-rewrite-support'},q.equipment.length+' of '+BUILDER_EQUIPMENT.length+' equipment types selected'),
        h('label',null,'Find equipment',h(UiField,{type:'search',value:equipmentQuery,disabled:busy,placeholder:'Search equipment',onChange:e=>setEquipmentQuery(e.target.value)})),
        h('div',{className:'wpb-rewrite-field-grid wpb-rewrite-builder-equipment','data-builder-equipment-search':true},
        ...[['Benches',['bench','inclinebench']],['Bars and racks',['barbell','rack','smith','pullup_bar']],['Machines',['machine','cable','leg_press']],['Free weights and bands',['dumbbell','bands']]].flatMap(([groupName,ids])=>{
            const visible=ids.filter(id=>BUILDER_EQUIPMENT.includes(id)&&(label(id)+' '+groupName+' '+({bench:'flat bench',inclinebench:'adjustable incline bench',smith:'smith machine',cable:'cable machine',pullup_bar:'pull up bar'}[id]??'')).toLowerCase().includes(equipmentQuery.trim().toLowerCase()));
            return visible.length?[h('h4',{key:groupName,className:'wpb-builder-equipment-category'},groupName),...visible.map(id=>h('label',{key:id,'data-selected':q.equipment.includes(id)?'true':'false'},h(UiField,{type:'checkbox',checked:q.equipment.includes(id),disabled:busy,
                onChange:e=>update('equipment',e.target.checked?[...q.equipment,id]:q.equipment.filter(x=>x!==id))}),({bench:'Bench',inclinebench:'Adjustable / incline bench',smith:'Smith machine',cable:'Cable machine'}[id]??label(id))))]:[];
        })),
        h('p',{className:'wpb-rewrite-support'},'Only equipment supported by plan generation is listed. Register exact available loads and machine variants in Gyms before starting a workout.')]),
        group('Training preferences',[
        h('div',{className:'wpb-builder-policy-list','data-builder-policy-group':'constraints'},
            toggle('Allow bodyweight exercises','allowBodyweight','Include eligible movements using bodyweight.'),
            toggle('Allow triceps on lower days','allowTricepsOnLower','Permit direct arm work on lower-body days.'),
            toggle('Allow supersets','allowSupersets','Permit alternating pairs; generation is a separate choice.'),
            toggle('Include warm-ups','includeWarmups','Generate reviewed warm-up rows where supported.')),
        h('h4',null,'Coaching during workouts'),
        h('div',{className:'wpb-builder-policy-list','data-builder-policy-group':'coaching'},
            toggle('Review live target adjustments','liveAdjustmentEnabled','Review a proposed change before applying it.'),
            toggle('Review adaptive rest','adaptiveRestEnabled','Review suggested rest changes before applying them.')),
        choose('Generate exercise pairs',q.automaticPairing,[{value:'none',label:'No automatic pairs'},
            {value:'ordered_sequence',label:'Sequential pairs · normal rest'},...(q.allowSupersets?[{value:'superset',label:'Alternating supersets · reviewed rest'}]:[])],v=>update('automaticPairing',v)),
        q.automaticPairing!=='none'&&h('p',null,'Pairs link compatible adjacent accessories without changing sets or rep targets. Review the generated groups before applying. No suitable pair means the original workout is retained. Unpair a specific planned workout from Home or Plan without removing its exercises.')]),
        group('Muscle priorities',[
        h('p',{className:'wpb-rewrite-support'},'Set the priorities that guide exercise selection and volume. All choices are reviewed against available time.'),
        h('div',{className:'wpb-rewrite-field-grid'},BUILDER_MUSCLES.map(m=>choose(label(m),q.musclePriorities[m]??(['traps','forearms','adductors','abductors','neck','lower_back'].includes(m)?'maintenance':'normal'),
            values(['maintenance','normal','high','specialization','primary']),v=>update('musclePriorities',{...q.musclePriorities,[m]:v}))))]),
        group('Excluded exercises',[
        h('p',null,'Excluded movements cannot appear in any generated block. Not choosing a required strength lift is different from excluding it.'),
        h('label',null,'Find exercise to exclude',h(UiField,{type:'search',value:excludeQuery,disabled:busy,onChange:e=>setExcludeQuery(e.target.value)})),
        excludeQuery.trim().length>=2&&h('div',null,EXERCISES.filter(e=>!q.excludedExerciseIds.includes(e.id)&&
            (e.name??label(e.id)).toLowerCase().includes(excludeQuery.trim().toLowerCase())).slice(0,12).map(e=>
            action('Exclude '+(e.name??label(e.id)),()=>{update('excludedExerciseIds',[...q.excludedExerciseIds,e.id]);setExcludeQuery('');},
                busy||q.anchors.some(a=>a.exerciseId===e.id),'tonal',{key:e.id}))),
        q.excludedExerciseIds.map(id=>h('div',{key:id},h('span',null,EXERCISES.find(e=>e.id===id)?.name??label(id)),
            action('Remove exclusion',()=>update('excludedExerciseIds',q.excludedExerciseIds.filter(x=>x!==id)),busy)))]),
        group('Personal exercise preferences',[
        h('p',null,'Choose registered personal isolation exercises to replace their matching reference movements when selected in productive blocks. Working sets and time are still determined by the engine. If a choice cannot be programmed, review it before saving.'),
        q.operation==='create_continuous'&&h('p',null,'For continuous personal exercises, select a single productive block, manual or hypertrophy phase strategy and no automatic pairing. Coaching renewal always requires a separate review.'),
        !personalOptions.length&&h('p',null,'No eligible personal exercises with exact registered default gym equipment. Create a personal exercise and register its equipment first.'),
        ...personalOptions.map(x=>h('label',{key:x.entry.id},h(UiField,{type:'checkbox','data-builder-personal-exercise':x.entry.id,
            checked:(q.personalExerciseIds??[]).includes(x.entry.id),disabled:busy,
            onChange:e=>update('personalExerciseIds',e.target.checked?[...(q.personalExerciseIds??[]),x.entry.id]:(q.personalExerciseIds??[]).filter(id=>id!==x.entry.id))}),
            x.entry.name+' · '+exerciseName(x.definition.baseExerciseId))),
        ...(q.personalExerciseIds??[]).filter(id=>!personalOptions.some(x=>x.entry.id===id)).map(id=>h('p',{key:id,role:'status'},'Saved personal choice is no longer available: '+id+' ',action('Remove unavailable choice',()=>update('personalExerciseIds',q.personalExerciseIds.filter(x=>x!==id)),busy))),
        (q.personalExerciseIds??[]).length>0&&h('p',null,'Personal exercises stay unpaired in this version. Optional automatic pairs may still link other eligible exercises. Only compatible productive-block rows may use personal choices.')]),
        group('Required strength lifts',[
        h('p',null,'Choose the lifts you want to prioritize. Add each training-day exposure separately, including incline or an optional third exposure. You do not have to include deadlifts.'),
        h('div',{className:'wpb-builder-cycle-summary','data-builder-strength-summary':true},
            h('strong',null,q.anchors.length+' '+(q.anchors.length===1?'lift exposure':'lift exposures')),
            h('span',null,new Set(q.anchors.map(a=>a.exerciseId)).size+' distinct lifts'),
            q.anchors.length===0?h('p',{className:'wpb-rewrite-support'},'No required lifts selected. The builder will use your other training choices, subject to goal requirements.'):
                h('ul',null,[...new Set(q.anchors.map(a=>a.exerciseId))].map(id=>h('li',{key:id,'data-builder-strength-lift':id},
                    exerciseName(id)+' · '+q.anchors.filter(a=>a.exerciseId===id).length+' exposures')))),
        h('div',{className:'wpb-builder-lift-groups','data-builder-lift-groups':true},
            strengthGroups.map(group=>{
                const entries=q.anchors.filter(a=>group.ids.includes(a.exerciseId));
                const choices=lifts.filter(l=>group.ids.includes(l.value));
                return h('div',{key:group.name,className:'wpb-builder-lift-group','data-builder-lift-group':group.name},
                    h('div',null,h('strong',null,group.name),
                        h('p',null,entries.length?entries.length+' '+(entries.length===1?'exposure':'exposures')+' per week · '+entries.map(a=>exerciseName(a.exerciseId)).join(' / '):'Not required as a main lift')),
                    choices.length>0&&action(entries.length?'Add exposure':'Choose lift',()=>setLift(old=>{
                        const {percentage,percentageStages,...rest}=old;
                        return {...rest,exerciseId:choices[0].value,sets:3,role:'primary_strength'};
                    }),busy,'text',{'data-builder-lift-shortcut':group.name,'aria-label':'Choose '+group.name+' for next exposure'}));
            })),
        unassigned.length>0&&h('p',{role:'status','data-builder-unassigned-lifts':true},'Reassign or explicitly remove the '+unassigned.length+' exposures whose saved days are no longer in the schedule.'),
        choose('Strength style',q.strengthStyle,values(['straight_curve','top_backoff']),v=>update('strengthStyle',v)),
        choose('Training day',days.some(d=>d.id===lift.dayId)?lift.dayId:days[0]?.id,days.map(d=>({value:d.id,label:d.id+' · '+label(d.intent)})),v=>setLift(old=>({...old,dayId:v}))),
        choose('Exercise',lift.exerciseId,[{value:'',label:'Choose a lift'},...lifts],v=>setLift(old=>({...old,exerciseId:v}))),
        choose('Lift loading protocol',percentageOption?.key??'standard',[{value:'standard',label:'Standard strength loading'},
            ...BUILDER_PERCENTAGE_OPTIONS.map(x=>({value:x.key,label:x.label}))],v=>setLift(old=>{
            const {percentage,percentageStages,...rest}=old,o=BUILDER_PERCENTAGE_OPTIONS.find(x=>x.key===v);
            return o?{...rest,sets:o.sets,role:o.role,percentage:{scheme:o.scheme,tier:o.tier,...(o.stage?{stage:o.stage}:{}),...(o.dayType?{dayType:o.dayType}:{})}}:rest;
        })),
        percentageOption?h('div',{'data-builder-percentage-lift':percentageOption.scheme},
            h('p',null,percentageOption.label+' · '+percentageOption.sets+' exact working sets · '+percentageOption.weeks.join(' or ')+' week blocks. Every block must be compatible.'),
            h('p',null,'This is a lift-loading protocol, not a complete branded program. Review the load basis separately on the exact registered gym equipment before starting.'),
            percentageOption.group&&h('p',{'data-builder-linked-percentage':percentageOption.group},percentageOption.group==='531beg-fsl-v1'?'Add the main and FSL exposures for the same lift on distinct days. Both use one reviewed training max.':'Add volume, recovery and intensity for the same lift on three distinct days in that order. All three use one reviewed working weight.'),
            (!selectedLift?.flags?.barbell||q.operation==='create_continuous')&&h('p',{role:'status'},'Choose a barbell lift and finite program or cycle.')):
            h('div',null,num('Required working sets',lift.sets,1,8,v=>setLift(old=>({...old,sets:v}))),
                choose('Exposure role',lift.role,values(['primary_strength','secondary_strength']),v=>setLift(old=>({...old,role:v})))),
        action('Add lift exposure',()=>update('anchors',[...q.anchors,{...lift,dayId:days.some(d=>d.id===lift.dayId)?lift.dayId:days[0].id}]),
            busy||!lift.exerciseId||q.excludedExerciseIds.includes(lift.exerciseId)||!Number.isSafeInteger(lift.sets)||lift.sets<1||lift.sets>(percentageOption?percentageOption.sets:8)||!!percentageOption&&(!selectedLift?.flags?.barbell||q.operation==='create_continuous'||lift.sets!==percentageOption.sets)||q.anchors.some(a=>a.dayId===(days.some(d=>d.id===lift.dayId)?lift.dayId:days[0]?.id)&&a.exerciseId===lift.exerciseId)),
        q.anchors.map((a,i)=>h('div',{key:a.dayId+':'+a.exerciseId,className:'wpb-rewrite-builder-block','data-builder-strength-exposure':a.dayId+':'+a.exerciseId},h('p',null,a.dayId+' · '+exerciseName(a.exerciseId)+' · '+a.sets+' sets'+(a.percentage?' · '+(builderPercentageOption(a.percentage)?.label??label(a.percentage.scheme)):'')+(a.percentageStages?' · Saved stages '+a.percentageStages.join(' → '):'')+(days.some(d=>d.id===a.dayId)?' · '+label(days.find(d=>d.id===a.dayId).intent):' · Needs new day')),
            choose('Move '+label(a.exerciseId)+' exposure',a.dayId,[...(!days.some(d=>d.id===a.dayId)?[{value:a.dayId,label:'Choose a new day ('+a.dayId+' unavailable)'}]:[]),...days.filter(d=>d.id===a.dayId||!q.anchors.some((b,j)=>j!==i&&b.dayId===d.id&&b.exerciseId===a.exerciseId)).map(d=>({value:d.id,label:d.id+' · '+label(d.intent)}))],
                v=>update('anchors',q.anchors.map((b,j)=>i===j?{...b,dayId:v}:b))),
            !a.percentage&&h('details',null,h(UiSummary,{variant:'disclosure'},'Edit sets and exposure role'),
                h('div',{className:'wpb-rewrite-field-grid'},
                    num('Working sets for '+exerciseName(a.exerciseId),a.sets,1,8,v=>update('anchors',q.anchors.map((b,j)=>i===j?{...b,sets:v}:b))),
                    choose('Role for '+exerciseName(a.exerciseId),a.role,values(['primary_strength','secondary_strength']),v=>update('anchors',q.anchors.map((b,j)=>i===j?{...b,role:v}:b))),
                    strengthGroups[0].ids.includes(a.exerciseId)&&choose('Pressing variation',a.exerciseId,
                        lifts.filter(l=>strengthGroups[0].ids.includes(l.value)&&!q.anchors.some((b,j)=>j!==i&&b.dayId===a.dayId&&b.exerciseId===l.value)),v=>update('anchors',q.anchors.map((b,j)=>i===j?{...b,exerciseId:v}:b))))),
            a.percentage?.scheme==='gzclp'&&q.operation==='create_cycle'&&h('div',{'data-builder-gzclp-stages':a.dayId+':'+a.exerciseId},
                h('p',null,'Optional explicit stage sequence. Every block must last one week. A saved successor requires qualifying actual performance and a separate load review before issuance.'),
                !a.percentageStages?action('Choose stages by block',()=>update('anchors',q.anchors.map((b,j)=>i===j?{...b,percentageStages:q.phases.map(()=>1)}:b)),busy,'tonal'):
                    h('div',null,
                        a.percentageStages.length!==q.phases.length&&h('p',{role:'status'},'Block count changed. Review every stage before creating the cycle.'),
                        a.percentageStages.map((stage,k)=>choose('Block '+(k+1)+' GZCLP stage',stage,[1,2,3].map(n=>({value:n,label:'Stage '+n+' · '+[5,6,10][n-1]+' sets'})),
                            v=>update('anchors',q.anchors.map((b,j)=>i===j?{...b,percentageStages:b.percentageStages.map((s,t)=>k===t?Number(v):s)}:b)))),
                        a.percentageStages.length!==q.phases.length&&action('Review stage count',()=>update('anchors',q.anchors.map((b,j)=>i===j?{...b,percentageStages:q.phases.map((_,k)=>b.percentageStages[k]??1)}:b)),busy,'tonal'),
                        action('Use stage 1 in every block',()=>update('anchors',q.anchors.map((b,j)=>{if(i!==j)return b;const {percentageStages,...rest}=b;return rest;})),busy,'text'))),
            action('Remove exposure',()=>update('anchors',q.anchors.filter((_,j)=>i!==j)),busy)))]),
        group('Training blocks',[
        h('div',{className:'wpb-builder-cycle-summary','data-builder-cycle-summary':true},
            h('strong',null,q.phases.reduce((n,p)=>n+(Number.isFinite(p.weeks)?p.weeks:0),0)+' weeks total'),
            h('span',null,q.phases.length+' '+(q.phases.length===1?'block':'blocks')),
            h('p',{className:'wpb-rewrite-support'},rotation?'Your selected coaching strategy sets the phase order. Review each duration.':'Arrange blocks in training order. Review the full cycle before saving.')),
        !rotation&&q.anchors.some(a=>a.percentageStages)&&h('p',{className:'wpb-rewrite-support'},'Block order is protected by your explicitly assigned lift-loading stages. Edit those stages before changing the order.'),
        q.phases.map((p,i)=>h('div',{key:i,className:'wpb-rewrite-builder-block','data-builder-cycle-block':i},
            h('div',{className:'wpb-builder-cycle-block-heading'},h('span',null,'Block '+(i+1)),!rotation&&q.operation!=='create_program'&&q.phases.length>1&&!q.anchors.some(a=>a.percentageStages)&&h('div',{className:'wpb-builder-cycle-block-order'},
                action('Move earlier',()=>moveDraftBlock(i,-1),busy||i===0,'text',{type:'button','data-builder-block-move':'earlier','aria-label':'Move block '+(i+1)+' earlier'}),
                action('Move later',()=>moveDraftBlock(i,1),busy||i===q.phases.length-1,'text',{type:'button','data-builder-block-move':'later','aria-label':'Move block '+(i+1)+' later'}))),
            rotation?h('h4',null,label(p.phase)):choose('Phase '+(i+1),p.phase,values(BUILDER_PHASES),v=>phaseChange(i,'phase',v)),
            num('Weeks',p.weeks,rotation?Math.max(p.phase==='peak'?2:1,strategy.phases[i].minWeeks):1,
                rotation?strategy.phases[i].maxWeeks:104,v=>phaseChange(i,'weeks',v)),
            !rotation&&i>0&&action(q.anchors.some(a=>a.percentageStages)?'Remove block and its stage':'Remove block',()=>setQ(old=>removeBuilderBlock(old,i)),busy))),
        !rotation&&q.operation!=='create_program'&&action('Add block',()=>update('phases',[...q.phases,{phase:'strength_accumulation',weeks:4}]),busy||q.phases.length>=8)]),
        h('div',{className:'wpb-rewrite-builder-summary','data-builder-summary':true},
            h('span',{className:'wpb-rewrite-support'},step===BUILDER_STAGES.length-1?'Requested training':'Draft at a glance'),
            h('strong',null,q.count+' days/week · '+q.minutes+' min/workout · '+q.phases.length+' '+(q.phases.length===1?'block':'blocks')+' · '+label(q.volumeApproach))),
        step===BUILDER_STAGES.length-1&&h('div',{'data-builder-choice-details':true,className:'wpb-rewrite-builder-review'},
            h('div',{className:'wpb-rewrite-builder-review-groups','data-builder-edit-links':true,role:'group','aria-label':'Edit training choices'},
                ...(()=>{
                    const reviewGroup=(index,children)=>h('section',{key:index,className:'wpb-builder-review-section','data-builder-review-section':index},
                        h('header',null,h('h4',null,BUILDER_STAGES[index]),
                            (!error||error.stage!==index)&&action('Edit '+BUILDER_STAGES[index],()=>move(index),busy,'text',{type:'button','data-builder-edit-stage':index})),...children);
                    return [
                        reviewGroup(0,[
                            h('strong',{className:'wpb-builder-review-plan-name'},q.name.trim()||'Unnamed plan'),
                            h('dl',{className:'wpb-rewrite-review-metrics'},
                                h('div',null,h('dt',null,'Mode'),h('dd',null,q.operation==='create_continuous'?label(q.preset):q.operation==='create_cycle'?'Training cycle':'Program')),
                                h('div',null,h('dt',null,'Experience'),h('dd',null,label(q.experience))),
                                h('div',null,h('dt',null,'Volume approach'),h('dd',null,label(q.volumeApproach))))]),
                        reviewGroup(1,[
                            h('dl',{className:'wpb-rewrite-review-metrics'},
                                h('div',null,h('dt',null,'Weekly split'),h('dd',null,publicSplitName(q.split))),
                                h('div',null,h('dt',null,'Scheduling'),h('dd',null,q.scheduleMode==='strict'?'Strict · '+(q.scheduleAnchor||'Date not selected'):'Flexible')),
                                q.scheduleMode==='strict'&&h('div',null,h('dt',null,'Week dates'),h('dd',null,days.map(d=>Number.isInteger(q.scheduleOffsets?.[d.id])?addCalendarDays(q.scheduleAnchor,q.scheduleOffsets[d.id])??'Date missing':'Unassigned').join(' · '))),
                                h('div',null,h('dt',null,'Session budget'),h('dd',null,q.minutes+' minutes')))]),
                        reviewGroup(2,[
                            h('div',{className:'wpb-builder-review-equipment','data-builder-equipment-list':true},
                                h('h5',null,'Selected equipment'),
                                h('ul',null,q.equipment.map(id=>h('li',{key:id},label(id)))),
                                h('p',{className:'wpb-rewrite-support'},q.allowBodyweight?'Bodyweight movements allowed.':'Bodyweight movements excluded.')),
                            q.equipment.length===1&&q.equipment[0]==='bands'&&q.allowBodyweight&&h('p',{className:'wpb-rewrite-support','data-builder-band-setup':true},
                                bodyweightBandsStarterAudit(EXERCISES)?.setupDisclosure??'Confirm your actual band resistance and secure support before training.'),
                            q.split==='arnold'&&q.count===6&&h('p',{className:'wpb-rewrite-support','data-builder-arnold-order':true},'Day 1 Chest + Back · Day 2 Shoulders + Arms · Day 3 Legs · Day 4 Chest + Back · Day 5 Shoulders + Arms · Day 6 Legs.'),
                            q.split==='upper_lower'&&q.count===2&&!q.allowBodyweight&&q.equipment.length===TWO_DAY_DUMBBELL_EQUIPMENT.length&&TWO_DAY_DUMBBELL_EQUIPMENT.every(id=>q.equipment.includes(id))&&h('p',{className:'wpb-rewrite-support','data-builder-two-day-setup':true},
                                twoDayDumbbellStarterAudit(EXERCISES)?.setupDisclosure??'Confirm actual dumbbells and a stable flat bench before training.'),
                            q.allowBodyweight&&q.equipment.length===GARAGE_GYM_EQUIPMENT.length&&GARAGE_GYM_EQUIPMENT.every(id=>q.equipment.includes(id))&&h('p',{className:'wpb-rewrite-support','data-builder-garage-setup':true},
                                garageGymStarterAudit(EXERCISES)?.setupDisclosure??'Confirm your actual load-rated pull-up bar and equipment before training.'),
                            q.equipment.length===1&&q.equipment[0]==='dumbbell'&&h('p',{className:'wpb-rewrite-support','data-builder-dumbbell-stock':true},'Dumbbell-only plan. No bench or rack is assumed. Review actual available weights before issuing a workout; a single fixed weight may not suit every movement.')]),
                        reviewGroup(3,[
                            h('p',null,'Focused muscles: '+(Object.entries(q.musclePriorities).filter(([,priority])=>['high','specialization','primary'].includes(priority)).map(([id])=>label(id)).join(', ')||'No explicit focus')),
                            h('p',null,'Excluded exercises: '+q.excludedExerciseIds.length+' · '+(q.automaticPairing==='none'?'No automatic pairing':label(q.automaticPairing))),
                            (q.personalExerciseIds??[]).length>0&&h('p',{'data-builder-personal-summary':true},'Personal exercise preferences: '+q.personalExerciseIds.map(id=>personalOptions.find(x=>x.entry.id===id)?.entry.name??id).join(' · '))]),
                        reviewGroup(4,[
                            h('dl',{className:'wpb-rewrite-review-metrics'},
                                h('div',null,h('dt',null,'Required lift exposures'),h('dd',null,q.anchors.length))),
                            unassigned.length>0&&h('p',{role:'status','data-builder-unassigned-lifts':true},'Required lift assignments need review before construction.'),
                            q.anchors.length>0&&h('details',null,h(UiSummary,{variant:'disclosure'},'Required lift placements'),h('ul',null,q.anchors.map(a=>h('li',{key:a.dayId+':'+a.exerciseId},a.dayId+' · '+label(a.exerciseId)+' · '+a.sets+' sets'+(a.percentage?' · '+(builderPercentageOption(a.percentage)?.label??label(a.percentage.scheme)):'')+(a.percentageStages?' · Saved stages '+a.percentageStages.join(' → '):'')+(days.some(d=>d.id===a.dayId)?' · '+label(days.find(d=>d.id===a.dayId).intent):' · Needs new day'))))),
                            h('p',{className:'wpb-rewrite-support'},'Required lifts retain their assigned days until you edit them.')]),
                        reviewGroup(5,[
                            h('h5',null,'Training blocks'),h('ol',{className:'wpb-builder-review-blocks'},q.phases.map((p,i)=>h('li',{key:i},h('strong',null,phaseTitle(p.phase)),h('span',null,p.weeks===''?'Weeks not set':p.weeks+' weeks'))))])
                    ];
                })()),
            h('p',{className:'wpb-rewrite-support'},(q.scheduleMode==='strict'?'Review exact dates in the proposal. ':'Train in plan order on available days. ')+'Review your new plan before saving it.')),
        step===BUILDER_STAGES.length-1&&refusal&&h(UiCard,{className:'wpb-rewrite-card','data-builder-review-refusal':refusal.reason},
            h('h3',null,'Plan not ready'),
            h('p',{role:'status'},refusal.message),
            h('p',null,'Nothing was saved. Your draft is retained; edit the choices and review again.'),
            h('details',null,h(UiSummary,{variant:'disclosure'},'Review reason'),
                h('p',null,refusal.reason),refusal.detail&&h('p',null,refusal.detail))),
        step===BUILDER_STAGES.length-1&&failure&&h(UiCard,{className:'wpb-rewrite-card','data-builder-feasibility':true},
            h('h3',null,'Training constraints need review'),
            h('p',{role:'status'},'No plan was saved. We could not build a plan that fits all your choices'+
                (failure.week?' in week '+failure.week:'')+'. This is not proof that every possible allocation is infeasible.'),
            h('p',null,'Muscle-volume estimates below are provisional coaching targets, not measured biological minimums. Your time, equipment, exclusions and required lifts still apply.'),
            failure.deficits.length>0&&h('ul',null,failure.deficits.map(t=>h('li',{key:t.id},
                label(t.id.split('.').slice(1).join('.'))+' · '+label(t.id.split('.')[0])+' sets: '+t.achieved+' of '+t.required+' targeted in the failed attempt',
                t.candidateCount!==undefined&&h('div',null,t.candidateCount===0?'No eligible exercise options in this allocation.':
                    t.availableCount+' of '+t.candidateCount+' candidate options have remaining capacity.',
                    Object.entries(t.blockedBy??{}).length>0&&h('small',null,' Limits: '+Object.entries(t.blockedBy).map(([k,n])=>label(k)+' ('+n+')').join(', ')))))),
            failure.constrainedCoverage&&h('div',{'data-constrained-capacity-failure':true},
                h('p',null,'Even the reduced-reference alternative could not maintain the selected coverage within the available capacity. Required lifts have not been removed.'),
                failure.competingCoverage?.length>0&&h('details',null,h(UiSummary,{variant:'disclosure'},'Competing muscle coverage in the alternate allocation'),
                    h('ul',null,failure.competingCoverage.map(t=>h('li',{key:t.id},
                        label(t.id.replaceAll('.',' '))+': '+t.achieved+' / '+t.required+' coverage sets'))))),
            failure.days.length>0&&h('ul',null,failure.days.map(d=>h('li',{key:d.id},label(d.id)+' · '+d.achieved+' of '+d.required+' required visits'))),
            failure.sessionCapacity?.length>0&&h('div',{'data-builder-session-capacity':true},
                h('h4',null,'Session capacity in the closest attempted allocation'),
                failure.capacityClassification==='time_saturated_attempt'&&h('p',null,'The missing work has no candidate with enough session time in this attempt.'),
                failure.capacityClassification==='capacity_blocked_attempt'&&h('p',null,'All options for the remaining work meet at least one binding limit in this attempt.'),
                failure.capacityClassification==='no_eligible_candidates'&&h('p',null,'Some muscles do not have a suitable exercise with your current choices. Review equipment, exclusions and your split.'),
                h('ul',null,failure.sessionCapacity.map(d=>h('li',{key:d.id},
                    'Day '+d.id.slice(1)+' · '+d.usedMinutes+' / '+d.maximumMinutes+' min · '+d.visits+' / '+d.maxVisits+' exercise visits')))),
            h('p',null,'Review the available equipment, required lifts, session length and muscle priorities. Changes require a new review; none are applied automatically.'),
            q.minutes<240&&action('Try '+Math.min(240,q.minutes+15)+' minutes',()=>{update('minutes',Math.min(240,q.minutes+15));},busy),
            failure.constrainedCoverage&&q.minutes<60&&q.count<=3&&h('p',null,'With only '+(q.minutes*q.count)+' minutes per week, consider a longer session or moving secondary lift exposures to distribute work. If you cannot add time, review a more limited set of focus muscles. Do not expect every high-volume target to fit.'),
            failure.constrainedCoverage&&q.minutes<60&&q.count<=3&&action('Review 60-minute sessions',()=>update('minutes',60),busy,'tonal'),
            BUILDER_SPLITS[q.split].some(n=>n>q.count)&&h('p',null,'Another training day may distribute the requested work more effectively. Changing the frequency requires reviewing lift placement.')),

        h('div',{className:'wpb-rewrite-builder-actions'},step>0&&action('Previous step',()=>move(step-1),busy,'text',{type:'button'}),
            step<BUILDER_STAGES.length-1&&action('Continue',()=>move(step+1),busy,'primary',{type:'button'}),
            step===BUILDER_STAGES.length-1&&action('Review new plan',undefined,busy,'primary',{type:'submit'})));
}


function QueuedTopologyReview({busy,onReview}){
    const [split,setSplit]=useState(false),[frequency,setFrequency]=useState(false);
    return h('div',{'data-queued-topology-review':true},
        h('p',null,'Your saved next-round settings may change the split or training frequency. Allow only changes you intend to review; nothing is applied yet.'),
        h('label',null,h('input',{type:'checkbox',checked:split,disabled:busy,onChange:e=>setSplit(e.target.checked)}),' Review a change of split'),
        h('label',null,h('input',{type:'checkbox',checked:frequency,disabled:busy,onChange:e=>setFrequency(e.target.checked)}),' Review a change of weekly training frequency'),
        action('Review saved next round',()=>onReview([...(split?['split']:[]),...(frequency?['frequency']:[])]),busy,'primary'));
}
function QueuedRoundConsent({review,busy,onApply}){
    const [preferences,setPreferences]=useState(false),[dose,setDose]=useState(false);
    const t=review.proposal.transition,m=t.preferenceReview.queued;
    return h('div',{'data-queued-round-consent':true},
        h('h3',null,'Accept the saved next round'),
        h('p',null,label(m.goal)+' · '+label(m.split)+' · '+m.days+' days per week · '+label(m.volumeApproach)),
        h('details',null,h(UiSummary,{variant:'disclosure'},'Exact preference changes'),
            h('ul',null,Object.entries(m).filter(([k])=>k!=='schemaVersion').map(([k,v])=>h('li',{key:k},
                label(k)+': '+JSON.stringify(t.preferenceReview.before[k]??null)+' → '+JSON.stringify(v))))),
        h('p',null,'Compare the next round with your last productive week. Reductions in direct work and fractional credits are shown separately, including planned phase changes.'),
        h('div',null,t.doseLossReview.weeks.map(w=>h('details',{key:w.weekId,open:w===t.doseLossReview.weeks[0]},
            h('summary',null,'Week '+w.weekId.split(':').at(-1)+' · '+label(w.phase)+' · '+w.workingSets+' working sets'),
            h('ul',null,w.losses.map(d=>h('li',{key:d.id},label(d.id.replaceAll('.',' '))+': '+d.before/1000+' → '+d.after/1000)))))),
        h('label',null,h('input',{type:'checkbox',checked:preferences,disabled:busy,onChange:e=>setPreferences(e.target.checked)}),' I accept these exact preference changes.'),
        h('label',null,h('input',{type:'checkbox',checked:dose,disabled:busy,onChange:e=>setDose(e.target.checked)}),' I accept the listed dose reductions.'),
        action('Apply consented next round',()=>onApply({queuedPreferenceFingerprint:t.preferenceFingerprint,
            queuedDoseLossFingerprint:t.doseLossFingerprint}),busy||!preferences||!dose,'primary'));
}

export function RewriteTrainingScreen({session,builderDraftStore}){
    const [screen,setScreen]=useState(null),[page,setPage]=useState('Home'),
        [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[settingsFocus,setSettingsFocus]=useState(null),[settingsQuery,setSettingsQuery]=useState(''),
        [preview,setPreview]=useState(null),[equipment,setEquipment]=useState(null),[planSessionDetail,setPlanSessionDetail]=useState(null),[railSlot,setRailSlot]=useState(null),
        [clock,setClock]=useState(null),[planWeek,setPlanWeek]=useState(null),
        [comparison,setComparison]=useState(null),[settingsReview,setSettingsReview]=useState(null),[volumeReport,setVolumeReport]=useState(null),[volumeCandidates,setVolumeCandidates]=useState(null),
        [libraryOpen,setLibraryOpen]=useState(false),[libraryQuery,setLibraryQuery]=useState(''),[libraryExactId,setLibraryExactId]=useState(null),[libraryMode,setLibraryMode]=useState('all'),[libraryStatus,setLibraryStatus]=useState('all'),[libraryOrder,setLibraryOrder]=useState('saved'),[libraryPreview,setLibraryPreview]=useState(null),
        [undoRevision,setUndoRevision]=useState(null),[builderOpen,setBuilderOpen]=useState(false),[builderFailure,setBuilderFailure]=useState(null),[galleryOpen,setGalleryOpen]=useState(false),
        [archivedReview,setArchivedReview]=useState(null),[archivedLoads,setArchivedLoads]=useState({}),
        [history,setHistory]=useState(null),[historyCorrection,setHistoryCorrection]=useState(null),[historyReceiptRepair,setHistoryReceiptRepair]=useState(null),[performanceReturn,setPerformanceReturn]=useState(null),
        [dashboard,setDashboard]=useState(null),[strength,setStrength]=useState(null),[profile,setProfile]=useState(null),[profileChange,setProfileChange]=useState(null),
        [gymDashboard,setGymDashboard]=useState(null),[gymChange,setGymChange]=useState(null),[plate,setPlate]=useState(null),[calculator,setCalculator]=useState(null),
        [injuries,setInjuries]=useState(null),[injuryChange,setInjuryChange]=useState(null),[injuryAdjustment,setInjuryAdjustment]=useState(null),[workoutNotes,setWorkoutNotes]=useState(null),
        [workoutEquipment,setWorkoutEquipment]=useState(null),[workoutEquipmentReview,setWorkoutEquipmentReview]=useState(null),[workoutAddition,setWorkoutAddition]=useState(null),[workoutAdditionReview,setWorkoutAdditionReview]=useState(null),[alternatives,setAlternatives]=useState(null),[focusMode,setFocusMode]=useState(false),[showLast,setShowLast]=useState(false),[workoutAdvice,setWorkoutAdvice]=useState(null);
    const [alternativesFromToday,setAlternativesFromToday]=useState(false);
    const [programDayScope,setProgramDayScope]=useState(null),[programExerciseScope,setProgramExerciseScope]=useState(null);
    const [compactChromeOpen,setCompactChromeOpen]=useState(false),[compactNotesWorkout,setCompactNotesWorkout]=useState(null);
    const [compactSetupScope,setCompactSetupScope]=useState(null);
    const [globalSearchOpen,setGlobalSearchOpen]=useState(false),[exerciseSearchTarget,setExerciseSearchTarget]=useState(null),[workoutSearchIndex,setWorkoutSearchIndex]=useState(null),[exerciseNotes,setExerciseNotes]=useState(null),[archivedNoteInventory,setArchivedNoteInventory]=useState(null);
    const pending=useRef(null),generation=useRef(0);
    const trainingRoot=useRef(null),reviewAnchor=useRef(null),fullWorkoutPosition=useRef(null),pendingFocusScroll=useRef(null);
    const settingsReturnFocus=useRef(null),lastSettingsDetail=useRef(null);
    useEffect(()=>{
        if(page!=='Settings'){lastSettingsDetail.current=null;return;}
        if(busy)return;
        const root=trainingRoot.current;
        if(!settingsFocus){
            lastSettingsDetail.current=null;
            const key=settingsReturnFocus.current;
            const row=key&&root?.querySelector('[data-settings-directory-key="'+key+'"]');
            if(row&&!row.disabled){
                settingsReturnFocus.current=null;
                row.scrollIntoView({block:'nearest'});row.focus({preventScroll:true});
            }
            return;
        }
        if(lastSettingsDetail.current===settingsFocus)return;
        const selector={appearance:'[data-rewrite-appearance]',engine:'[data-rewrite-engine-management]',
            preferences:'[data-rewrite-training-preferences]',workout:'[data-rewrite-workout-preferences]',reminders:'[data-training-calendar-export]',
            about:'[data-rewrite-about]',exercises:'[data-rewrite-custom-settings]'}[settingsFocus];
        if(!selector)return;
        const anchor=root?.querySelector(selector)?.closest('.wpb-rewrite-card')??root?.querySelector(selector);
        if(!anchor||!root)return;
        root.scrollTop=Math.max(0,root.scrollTop+anchor.getBoundingClientRect().top-root.getBoundingClientRect().top-(root.querySelector('.wpb-rewrite-chrome')?.getBoundingClientRect().height??0)-12);
        lastSettingsDetail.current=settingsFocus;
        anchor.setAttribute('tabindex','-1');anchor.focus({preventScroll:true});
    },[page,settingsFocus,busy]);
    const [restVibration,setRestVibration]=useState(readRestVibrationPreference);
    const changeRestVibration=enabled=>{
        if(writeRestVibrationPreference(enabled))setRestVibration(enabled);
        else {if(!enabled)setRestVibration(false);setMessage('Unable to save rest alert preference on this device.');}
    };
    const [keepAwake,setKeepAwake]=useState(readKeepAwakePreference);
    const wakeSupported=screenWakeLockSupported();
    const toggleKeepAwake=()=>{const next=!keepAwake;writeKeepAwakePreference(next);setKeepAwake(next);};
    const [workoutHistory,setWorkoutHistory]=useState(null);
    const [supplementalSetReview,setSupplementalSetReview]=useState(null);
    const [manualAmplifierReview,setManualAmplifierReview]=useState(null);
    useEffect(()=>()=>session.invalidateManualAmplifierReview(),[session]);
    useEffect(()=>()=>session.invalidateWorkoutAdvice(),[session]);
    const [amplifierRetry,setAmplifierRetry]=useState(false);
    const [newNoteVersion,setNewNoteVersion]=useState(0);
    const [feedbackTarget,setFeedbackTarget]=useState(null);
    const [pairTool,setPairTool]=useState(null);
    const [levelSheet,setLevelSheet]=useState(null),[levelSaveUnknown,setLevelSaveUnknown]=useState(false);
    const [frameTheme,setFrameTheme]=useState(()=>readPresentationTheme());
    const [workoutCompletion,setWorkoutCompletion]=useState(null);
    const loadBuilderDraft=()=>({session,value:builderDraftStore?.read()??null});
    const [draftState,setDraftState]=useState(loadBuilderDraft);
    const [draftStorageIssue,setDraftStorageIssue]=useState(null);
    const builderDraft=draftState.session===session?draftState.value:null;
    const hasBuilderDraft=builderDraft!==null;
    const draftWasApplied=Boolean(builderDraft?.applyingPlanId&&screen?.library?.some(plan=>plan.id===builderDraft.applyingPlanId));
    function editBuilderDraft(field,fallback,update){
        setDraftState(previous=>{
            const value=previous.session===session?previous.value:null;
            const draft={choices:value?.choices??null,lift:value?.lift??null,...(value?.step!==undefined?{step:value.step}:{})};
            return {session,value:{...draft,[field]:update(draft[field]??fallback)}};
        });
    }
    function showBuilder(open){
        setBuilderOpen(open);setGalleryOpen(false);setSettingsReview(null);setBuilderFailure(null);
    }
    function useGalleryStarter(entry){
        if(busy||screen?.selectionLocked||hasBuilderDraft)return;
        const choices=galleryStarter(entry);
        if(!choices||normalizeBuilderChoices(choices).status!=='builder_ready')return;
        setDraftState({session,value:{choices,lift:structuredClone(DEFAULT_BUILDER_LIFT),step:0}});
        showBuilder(true);
    }
    function resetBuilderDraft(){
        showBuilder(false);setDraftState({session,value:null,clear:hasBuilderDraft});
    }
    useLayoutEffect(()=>{
        if(draftState.session!==session||!builderDraftStore)return;
        if(draftWasApplied){resetBuilderDraft();return;}
        const saved=builderDraftStore.write(draftState.value);
        const issue=draftState.value?'Could not save this draft for reload.':draftState.clear?'Could not clear the stored draft.':null;
        setDraftStorageIssue(saved?null:issue);
    },[draftState,session,builderDraftStore,draftWasApplied]);
    const lastVibration=useRef(null);
    const workoutView=screen?.freestyleView??screen?.view;
    const active=workoutView?.activeWorkout,freestyleActive=!!active?.issuance?.freestyle;
    const bestWorkoutSets=useMemo(()=>reviewWorkoutBestSets(active?.rows),[active?.rows]);
    const [freestyleDashboard,setFreestyleDashboard]=useState(null),[freestyleReview,setFreestyleReview]=useState(null),[freestyleRoutineReview,setFreestyleRoutineReview]=useState(null);
    // Review content replaces the draft and may sit far below an active
    // program's Today card. Bring the new review into view, without moving
    // the workout logger or writing training state.
    useEffect(()=>{
        if(page!=='Home'||busy||(!freestyleReview&&!freestyleRoutineReview))return;
        const panel=trainingRoot.current?.querySelector(freestyleReview?'[data-freestyle-start-review]':'[data-freestyle-routine-review]');
        const heading=panel?.querySelector('h3');
        if(!panel||!heading)return;
        heading.focus({preventScroll:true});
        panel.scrollIntoView({block:'start',behavior:'instant'});
    },[page,busy,freestyleReview,freestyleRoutineReview]);
    useEffect(()=>page==='Workout'&&active?.workoutId&&keepAwake&&wakeSupported?holdWorkoutScreenAwake():undefined,
        [page,active?.workoutId,keepAwake,wakeSupported]);
    // A soft keyboard or resized window can conceal a still-focused
    // numeric editor under the persistent rest dock. Keep that existing
    // field visible without changing focus, draft, timer or execution state.
    useEffect(()=>{
        if(page!=='Workout'||!active?.workoutId)return;
        let frame=0;
        const reveal=()=>{
            cancelAnimationFrame(frame);
            frame=requestAnimationFrame(()=>{
                const field=document.activeElement,main=trainingRoot.current;
                if(!main?.contains(field)||!field.matches('input:is([name="load"],[name="reps"],[name="rir"])')||
                    !field.closest('[data-row-id]'))return;
                const viewport=window.visualViewport;
                if((viewport?.height??window.innerHeight)>699)return;
                const dock=main.closest('.wpb-m3-workout-shell')?.querySelector('[data-workout-navigation]')??main.querySelector('[data-workout-navigation]');
                const chrome=main.querySelector('[data-workout-header]'),r=field.getBoundingClientRect(),m=main.getBoundingClientRect();
                const top=Math.max(m.top,chrome?.getBoundingClientRect().bottom??m.top,viewport?.offsetTop??0);
                const bottom=Math.min(m.bottom,dock?.getBoundingClientRect().top??m.bottom,(viewport?.offsetTop??0)+(viewport?.height??window.innerHeight));
                if(r.top<top+4||r.bottom>bottom-4)field.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
            });
        };
        window.addEventListener('resize',reveal);
        window.visualViewport?.addEventListener('resize',reveal);
        const main=trainingRoot.current;
        main?.addEventListener('focusin',reveal);
        return ()=>{cancelAnimationFrame(frame);window.removeEventListener('resize',reveal);window.visualViewport?.removeEventListener('resize',reveal);main?.removeEventListener('focusin',reveal);};
    },[page,active?.workoutId]);
    const [warmupEditor,setWarmupEditor]=useState(null);
    // The incumbent App.js update listener is not mounted on this route.
    const [updateWorker,setUpdateWorker]=useState(null),[updateApplying,setUpdateApplying]=useState(false);
    const updateFlight=useRef(false);
    useEffect(()=>{
        const sw=globalThis.navigator?.serviceWorker;
        if(!sw)return;
        let live=true;
        const check=()=>sw.getRegistration().then(reg=>{
            if(live)setUpdateWorker(reg?.waiting??null);
        }).catch(()=>{});
        const ready=event=>{if(live)setUpdateWorker(event.detail?.waiting??null);};
        globalThis.addEventListener('wpb:update-ready',ready);
        globalThis.document.addEventListener('visibilitychange',check);
        sw.addEventListener('controllerchange',check);
        void check();
        return ()=>{live=false;globalThis.removeEventListener('wpb:update-ready',ready);
            globalThis.document.removeEventListener('visibilitychange',check);sw.removeEventListener('controllerchange',check);};
    },[]);
    function applyAppUpdate(){
        if(!screen||active||screen.selectionLocked||pending.current||busy||updateFlight.current)return;
        if(updateWorker?.state!=='installed'){setUpdateWorker(null);return;}
        updateFlight.current=true;setUpdateApplying(true);setBusy(true);
        try{
            globalThis.__pursuitUpdateRequested=true;
            updateWorker.postMessage({type:'SKIP_WAITING'});
        }catch{globalThis.__pursuitUpdateRequested=false;updateFlight.current=false;setUpdateApplying(false);setBusy(false);setMessage('Update could not start. Reopen the app and try again.');}
    }
    const creatingPlan=page==='Program'&&builderOpen&&!!screen&&!active;
    const managingProgram=page==='Program'&&!creatingPlan;
    // Sticky chrome can contain a second navigation row, a wrapped title or
    // accessibility-scaled text. Reserve its measured height for native
    // scrollIntoView and keyboard focus, rather than a fixed phone estimate.
    // Keep the original workout logger's independently owned scroll geometry.
    useLayoutEffect(()=>{
        const main=trainingRoot.current,chrome=main?.querySelector('.wpb-rewrite-chrome');
        if(!main||!chrome||page==='Workout')return;
        const measure=()=>{
            const clearance=Math.ceil(chrome.getBoundingClientRect().height)+12;
            if(clearance>12)main.style.setProperty('--pi-rewrite-scroll-clearance',clearance+'px');
        };
        measure();
        const observer=typeof ResizeObserver==='function'?new ResizeObserver(measure):null;
        observer?.observe(chrome);
        window.addEventListener('resize',measure,{passive:true});
        return ()=>{observer?.disconnect();window.removeEventListener('resize',measure);main.style.removeProperty('--pi-rewrite-scroll-clearance');};
    },[page,creatingPlan]);
    // Management and creation share a scroll viewport, but open at their own headings.
    useEffect(()=>{if(trainingRoot.current)trainingRoot.current.scrollTop=0;},[page,creatingPlan]);
    const workingRows=active?.rows.filter(row=>row.kind==='working')??[];
    const remainingWorking=workingRows.filter(row=>row.status==='pending').length;
    const completedWorking=workingRows.filter(row=>row.status==='performed').length;
    const omittedWorking=workingRows.length-remainingWorking-completedWorking;
    const emptyFreestyle=!!active?.issuance?.freestyle?.emptyGymId&&active.rows.length===0;
    const canFinishWorkout=active&&!busy&&completedWorking>0&&!active.rows.some(row=>row.status==='pending');
    const [emptyDiscard,setEmptyDiscard]=useState(null);
    const focusRow=nextWorkoutFocusRow(active);
    // A resolved set may change the next executable slot (including paired
    // sequences). Follow that controller projection, not an index increment.
    // Manual browsing remains stable while the executable row is unchanged.
    useLayoutEffect(()=>{if(focusRow)setRailSlot(null);},[active?.workoutId,focusRow?.id]);
    // Keep view-only focus state scoped to the actual workout. Never
    // scroll or reset a draft in response to a clock tick or a revision.
    useLayoutEffect(()=>{
        setFocusMode(false);setRailSlot(null);
        fullWorkoutPosition.current=null;pendingFocusScroll.current=null;
    },[active?.workoutId,session]);
    useLayoutEffect(()=>{
        const requested=pendingFocusScroll.current;
        if(requested===null||page!=='Workout'||!trainingRoot.current)return;
        pendingFocusScroll.current=null;
        trainingRoot.current.scrollTop=requested;
    },[focusMode,page]);
    const toggleWorkoutFocus=()=>{
        if(!active||busy)return;
        session.invalidateWorkoutAdvice();setWorkoutAdvice(null);
        if(!focusMode){
            fullWorkoutPosition.current={workoutId:active.workoutId,top:trainingRoot.current?.scrollTop??0,railSlot};
            pendingFocusScroll.current=0;
            setFocusMode(true);
        }else{
            const saved=fullWorkoutPosition.current;
            pendingFocusScroll.current=saved?.workoutId===active.workoutId?saved.top:0;
            setRailSlot(saved?.workoutId===active.workoutId?saved.railSlot:null);
            fullWorkoutPosition.current=null;setFocusMode(false);
        }
    };
    const pendingExtension=active?.rows.find(r=>r.kind==='extension'&&r.status==='pending');
    const focusGroup=focusRow?groupFor(active,focusRow.id):null;
    // Preserve unsaved drafts through focus transitions; hidden slots are inert.
    const visibleRows=active?.rows??[];
    const railRows=active?[...new Set(active.rows.map(r=>r.identity.slotId))].map(slot=>{const rows=active.rows.filter(r=>r.identity.slotId===slot&&r.kind==='working');const first=active.rows.find(r=>r.identity.slotId===slot);return {id:slot,name:workoutExerciseBySlot(active,slot)?.customCatalog?.entry.name??exerciseName(first.identity.exerciseId),workingSets:rows.length,completedSets:rows.filter(r=>r.status==='performed').length};}):[];
    const automaticSlot=focusRow?.identity.slotId??railRows.at(-1)?.id;
    const selectedWorkoutIndex=Math.max(0,railRows.findIndex(r=>r.id===(focusMode?automaticSlot:(railRows.some(row=>row.id===railSlot)?railSlot:automaticSlot))));
    const selectedWorkoutSlot=railRows[selectedWorkoutIndex]?.id;
    const compactExerciseId=active?.rows.find(r=>r.identity.slotId===selectedWorkoutSlot)?.identity.exerciseId;
    const compactSetupKey=active&&compactExerciseId?JSON.stringify([active.workoutId,selectedWorkoutSlot,compactExerciseId]):null;
    const compactPinned=(workoutView?.pinnedNotes?.notes??[]).filter(n=>n.scope.exerciseId===compactExerciseId);
    const compactCues=(screen?.exerciseSetups??[]).find(s=>s.exerciseId===compactExerciseId)?.fields??[];
    const compactSetupOpen=!!compactSetupKey&&compactSetupScope===compactSetupKey;
    useEffect(()=>{
        if(!compactSetupOpen||page!=='Workout')return;
        const outside=e=>{if(!e.target?.closest?.('[data-compact-setup-panel],[data-compact-setup-toggle]'))setCompactSetupScope(null);};
        const escape=e=>{if(e.key==='Escape')setCompactSetupScope(null);};
        // Close after the outside click, not on pointer-down: moving
        // rows before the click would interfere with the actual Log action.
        document.addEventListener('click',outside);document.addEventListener('keydown',escape);
        const frame=requestAnimationFrame(()=>{
            const root=trainingRoot.current;
            if(!root||window.innerHeight>699)return;
            const row=root.querySelector('[data-workout-slot]:not([hidden]) [data-active="1"]');
            if(!row)return;
            const dock=root.closest('.wpb-m3-workout-shell')?.querySelector('[data-workout-navigation]')??root.querySelector('[data-workout-navigation]');
            const bottom=Math.min(root.getBoundingClientRect().bottom,dock?.getBoundingClientRect().top??window.innerHeight);
            const excess=row.getBoundingClientRect().bottom-bottom+4;
            if(excess>0)root.scrollTop+=excess;
        });
        return ()=>{cancelAnimationFrame(frame);document.removeEventListener('click',outside);document.removeEventListener('keydown',escape);};
    },[compactSetupOpen,page]);
    const levelRows=active?.rows.filter(r=>r.identity.slotId===selectedWorkoutSlot&&r.kind==='working'&&r.status==='pending')??[];
    const levelStock=workoutView?.actualEntryStock?.bySlotId?.[selectedWorkoutSlot];
    const levelAvailable=levelRows.length>0&&levelRows.every(r=>!r.manualSupplementalSet&&!r.acceptedLiveAdvice&&ordinaryPendingTargetEditable(active,r))&&!!levelStock?.loads?.length;
    const latestLevel=active?.events.at(-1)?.type==='level_remaining'?active.events.at(-1):null;
    const settleLevel=result=>{
        if(result.status==='training_ready'){setLevelSaveUnknown(false);setLevelSheet(null);}
        else if(result.reason==='PERSISTENCE_RESULT_UNKNOWN'){setLevelSaveUnknown(true);setLevelSheet(null);setMessage('Level save unconfirmed. Retry the original request to check whether it was recorded.');}
        else {setLevelSaveUnknown(false);}
    };
    const chooseWorkoutExercise=index=>{
        if(!active||busy||pending.current)return;
        const slot=railRows[index]?.id;if(!slot)return;
        session.invalidateWorkoutAdvice();setWorkoutAdvice(null);
        fullWorkoutPosition.current=null;pendingFocusScroll.current=null;setRailSlot(slot);setFocusMode(false);
        requestAnimationFrame(()=>{
            const root=trainingRoot.current,row=[...(root?.querySelectorAll('[data-workout-slot]:not([hidden])')??[])].find(el=>el.dataset.workoutSlot===slot);
            // A single exercise canvas starts at the top. Scrolling to the row
            // hides the rail and progress summary behind sticky chrome.
            if(root&&row)root.scrollTop=0;
        });
    };
    // Focus footer submits the exact visible row's native form, preserving
    // validation, draft values, group ordering and the existing command path.
    const submitFocusedSet=()=>{
        if(!active||!focusMode||!focusRow||busy||pending.current)return;
        const row=[...(trainingRoot.current?.querySelectorAll('[data-row-id]')??[])].find(el=>el.dataset.rowId===focusRow.id);
        const form=row?.querySelector('form'),submit=form?.querySelector('button[type="submit"]');
        if(form&&submit&&!submit.disabled)form.requestSubmit(submit);
    };
    function run(command,after,resultIsScreen=false,settleTogether=false){
        const reasonText=reason=>['ISSUED_AMPLIFIER_DECISION_PROVENANCE_REQUIRED','MANUAL_AMPLIFIER_DECISION_PROVENANCE_REQUIRED'].includes(reason)?
            (page==='Workout'&&active?'The previous extension decision could not be verified. Stop the optional extension to save your completed working sets.':
                'Some previous extension decisions need a history review before records can be verified. Your logged workouts have not been changed.'):label(reason);
        if(updateFlight.current)return Promise.resolve();
        if(pending.current)return pending.current.promise;
        const token=generation.current,job={promise:null};
        pending.current=job;setBusy(true);setMessage('');
        job.promise=(async()=>{
            try{
                const result=await command();
                if(token!==generation.current)return;
                if(result?.reason&&!['training_ready','workout_start_review','screen_equipment_review','training_screen_ready','training_screen_selection_required'].includes(result.status))
                    setMessage(reasonText(result.reason));
                // The write may already be durable. Keep the recovery review mounted
                // until Check again reads the authoritative workspace.
                if(screen?.status==='training_screen_effort_recovery_required'&&result?.reason==='PERSISTENCE_RESULT_UNKNOWN')return;
                if(after&&!settleTogether)after(result);
                const next=resultIsScreen?result:await session.read();
                if(token===generation.current){
                    if(after&&settleTogether)after(result);
                    setScreen(next);
                    if((next.status==='training_screen_ready'||next.freestyleView)&&next.selectionLocked&&(!screen?.selectionLocked||screen.status==='training_screen_effort_recovery_required'))setPage('Workout');
                    if(next.reason)setMessage(reasonText(next.reason));
                }
            }catch(error){if(token===generation.current)setMessage(label(error?.message??'Training command failed'));}
            finally{
                if(pending.current===job)pending.current=null;
                if(token===generation.current)setBusy(false);
            }
        })();
        return job.promise;
    }
    useEffect(()=>{
        // React may clean up and re-run the mount effect while the
        // exclusive read is still pending. Wait for that read to settle
        // before opening the new generation; never leave busy stuck.
        const token=++generation.current;
        setBusy(true);setScreen(null);setPreview(null);setEquipment(null);setSettingsQuery('');settingsReturnFocus.current=null;setGlobalSearchOpen(false);setExerciseSearchTarget(null);setWorkoutSearchIndex(null);setExerciseNotes(null);setArchivedNoteInventory(null);
        showBuilder(false);setDraftState(loadBuilderDraft());
        setComparison(null);setSettingsReview(null);setVolumeReport(null);setVolumeCandidates(null);setUndoRevision(null);setLibraryOpen(false);setLibraryQuery('');setLibraryExactId(null);setLibraryMode('all');setLibraryStatus('all');setLibraryOrder('saved');setLibraryPreview(null);
        setArchivedReview(null);setArchivedLoads({});setPlanWeek(null);setHistory(null);setHistoryCorrection(null);setHistoryReceiptRepair(null);setPerformanceReturn(null);setDashboard(null);setStrength(null);setProfile(null);setProfileChange(null);setGymDashboard(null);setGymChange(null);setPlate(null);setCalculator(null);setInjuries(null);setInjuryChange(null);setInjuryAdjustment(null);setWorkoutNotes(null);setCompactNotesWorkout(null);setWorkoutEquipment(null);setWorkoutEquipmentReview(null);setWorkoutAddition(null);setWorkoutAdditionReview(null);setAlternatives(null);setFocusMode(false);setShowLast(false);setWorkoutAdvice(null);setRestVibration(readRestVibrationPreference());setWorkoutHistory(null);setWorkoutCompletion(null);lastVibration.current=null;
        async function open(){
            if(pending.current)await pending.current.promise;
            if(token===generation.current)await run(()=>session.read(),undefined,true);
        }
        void open();
        return ()=>{generation.current++;};
    },[session]);
    useEffect(()=>{
        setClock(null);
        if(!active)return;
        let stopped=false,reading=false;
        async function sample(){
            if(stopped||reading||pending.current)return;
            reading=true;
            try{
                const result=await session.reviewClock();
                if(!stopped&&!pending.current&&result.reason!=='TRAINING_COMMAND_PENDING')setClock(result);
            }catch{if(!stopped)setClock({status:'workout_clock_unresolved',reason:'Clock review unavailable'});}
            finally{reading=false;}
        }
        void sample();
        const timer=setInterval(sample,1000);
        // A hidden tab can be throttled. Recheck immediately on return
        // rather than treating missed interval callbacks as elapsed time.
        document.addEventListener('visibilitychange',sample);
        globalThis.addEventListener('focus',sample);
        globalThis.addEventListener('pageshow',sample);
        return ()=>{stopped=true;clearInterval(timer);
            document.removeEventListener('visibilitychange',sample);
            globalThis.removeEventListener('focus',sample);
            globalThis.removeEventListener('pageshow',sample);};
    },[session,screen?.workspaceRevision,active?.workoutId,active?.revision]);
    const exactClock=active&&clock?.status==='workout_clock_ready'&&
        clock.workspaceRevision===screen?.workspaceRevision&&clock.workoutRevision===active.revision?clock:null;
    const dueRestAlert=exactClock?.restAlert??null;
    // Canonical measured session duration (includes rest while running).
    // A reset never changes issuance or historical workout timestamps.
    const sessionAge=exactClock&&Number.isSafeInteger(exactClock.durationMs)?
        Math.floor(exactClock.durationMs/1000):null;
    const durationPaused=exactClock?.durationPaused===true;
    const durationIncomplete=exactClock?.durationIncomplete===true;
    const ageDigits=sessionAge===null?'—':Math.floor(sessionAge/3600)+':'+String(Math.floor(sessionAge/60)%60).padStart(2,'0')+':'+String(sessionAge%60).padStart(2,'0');
    useEffect(()=>{
        if(page!=='Workout'||!dueRestAlert||!restVibration)return;
        // A due alert can already be visible in React state while the
        // document is hidden. Reconsider vibration on visibility changes
        // even when the exact timer identity did not change.
        const signal=()=>{
            if(document.hidden||lastVibration.current===dueRestAlert.id)return;
            lastVibration.current=dueRestAlert.id;
            try{globalThis.navigator?.vibrate?.([180,80,180]);}catch{/* Browser may decline vibration. */}
        };
        signal();
        document.addEventListener('visibilitychange',signal);
        return ()=>document.removeEventListener('visibilitychange',signal);
    },[page,dueRestAlert?.id,restVibration]);
    const acknowledgeRest=()=>run(()=>session.acknowledgeRestAlert({workspaceRevision:screen.workspaceRevision,
        workoutRevision:active.revision,alertId:dueRestAlert.id}),result=>{
        if(result.status==='training_ready')setClock(c=>c?{...c,restAlert:null}:c);
    });
    const checkHistoryReceipts=workoutId=>run(()=>session.reviewReceiptRepair({workspaceRevision:history.workspaceRevision,workoutId}),result=>{
        setHistoryReceiptRepair(['receipt_repair_review','receipt_repair_not_needed'].includes(result.status)?result:null);
    });
    const cancelHistoryReceipts=()=>run(()=>session.cancelReceiptRepair(),()=>setHistoryReceiptRepair(null));
    const applyHistoryReceipts=()=>run(()=>session.acceptReceiptRepair({review:historyReceiptRepair,accepted:true,
        offset:history.offset,archiveOffset:history.archive.offset,archiveProgramId:history.archive.programId??'',filter:history.filter}),result=>{
        if(result.status==='training_ready'){
            setHistory(result.history?.status==='training_history_ready'?result.history:null);
            setHistoryReceiptRepair(null);setDashboard(null);setStrength(null);setComparison(null);setMessage('Derived training records restored. Actual workouts are unchanged.');
        }else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setHistoryReceiptRepair(null);
    });
    const reviewHistoryCorrection=(w,row,actual)=>{
        setHistoryCorrection(null);
        return run(()=>session.reviewHistoryCorrection({workspaceRevision:history.workspaceRevision,
            workoutId:w.workoutId,workoutRevision:w.revision,rowId:row.id,actual}),result=>{
                if(result.status==='history_correction_review')setHistoryCorrection(result);
            });
    };
    const acceptHistoryCorrection=()=>run(()=>session.acceptHistoryCorrection({
        fingerprint:historyCorrection.approvalFingerprint,accepted:true,offset:history.offset,archiveOffset:history.archive.offset,archiveProgramId:history.archive.programId??'',filter:history.filter
    }),result=>{
        if(result.status==='training_ready'){
            setHistory(result.history?.status==='training_history_ready'?result.history:null);
            setHistoryCorrection(null);setMessage('Historical actual corrected.');
        }else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setHistoryCorrection(null);
    });
    const loadHistory=(offset=0,archiveOffset=0,filter={},archiveProgramId='')=>run(()=>session.readHistory({
        workspaceRevision:screen.workspaceRevision,offset,archiveOffset,archiveProgramId,filter}),result=>{
        setHistory(result.status==='training_history_ready'?result:null);setHistoryCorrection(null);setHistoryReceiptRepair(null);
    });
    // The inline panel owns its scoped empty/unavailable state. Do not also
    // emit a persistent global error banner for an untrained movement.
    const openInlineWorkoutHistory=(row,offset=0)=>run(async()=>({history:await session.readHistory({
        workspaceRevision:screen.workspaceRevision,offset,filter:{exerciseId:row.identity.exerciseId,
            equipmentScope:JSON.stringify([row.identity.exerciseId,row.identity.gymId,row.identity.equipmentInstanceId,row.identity.attachmentId,row.target.unit])}})}),({history:result})=>{
        setWorkoutHistory({workoutId:active.workoutId,slotId:row.identity.slotId,revision:screen.workspaceRevision,
            result,scope:row.identity,unit:row.target.unit});
    });
    const loadArchivedNoteInventory=options=>run(()=>session.readArchivedNoteInventory({workspaceRevision:screen.workspaceRevision,...options}),result=>setArchivedNoteInventory(result.status==='archived_note_inventory_ready'?result:null));
    const loadExerciseNotes=exerciseId=>run(()=>session.readExerciseNotes({workspaceRevision:screen.workspaceRevision,exerciseId}),result=>setExerciseNotes(result.status==='exercise_notes_ready'?result:null));
    const saveExerciseNote=(exerciseId,choices)=>run(()=>session.saveExerciseNote({workspaceRevision:screen.workspaceRevision,exerciseId,...choices}),result=>{
        if(['training_note_ready','training_note_already_applied'].includes(result.status)){setExerciseNotes(result.dashboard?.status==='exercise_notes_ready'?result.dashboard:null);setMessage('Exercise note saved.');}
    });
    const loadDashboard=(scope=null,volume=false)=>run(()=>session.readPerformanceDashboard({
        workspaceRevision:screen.workspaceRevision,scope,volume}),result=>{
        setDashboard(result.status==='performance_dashboard_ready'?result:null);
    });
    const loadStrength=(choices={})=>run(()=>session.readStrengthDashboard({
        workspaceRevision:screen.workspaceRevision,...choices}),result=>{
        if(result.status==='strength_dashboard_ready')setStrength(result);
    });
    const loadProfile=(displayUnit='lb',includeStrength=page==='Profile')=>run(async()=>{
        const request={workspaceRevision:screen.workspaceRevision,displayUnit};
        const result=await session.readProfileDashboard(request);
        if(result.status==='profile_dashboard_ready'&&includeStrength){
            const profileStrength=await session.readStrengthDashboard(request);
            return {...result,profileStrength};
        }
        return result;
    },result=>{
        if(result.status==='profile_dashboard_ready'){
            setProfile(result);
            if(includeStrength)setStrength(result.profileStrength?.status==='strength_dashboard_ready'?result.profileStrength:null);
        }
    });
    const reviewProfileChange=(type,value,previousEventId)=>run(()=>session.reviewProfileChange({
        workspaceRevision:screen.workspaceRevision,type,value,previousEventId}),result=>{
        if(result.status==='profile_change_review')setProfileChange(result);
    });
    const acceptProfileChange=()=>run(()=>session.acceptProfileChange({
        fingerprint:profileChange.approvalFingerprint,accepted:true,displayUnit:profile?.displayUnit??'lb'}),result=>{
        if(['profile_event_ready','profile_already_applied'].includes(result.status)){
            setProfile(result.dashboard?.status==='profile_dashboard_ready'?result.dashboard:null);
            setProfileChange(null);setStrength(null);setMessage('Profile updated.');
        }else if(result.reason!=='PROFILE_PERSISTENCE_RESULT_UNKNOWN')setProfileChange(null);
    });
    const acceptExerciseGoal=(scope,successMessage='Exercise goal updated.')=>run(async()=>{
        const result=await session.acceptProfileChange({fingerprint:profileChange.approvalFingerprint,accepted:true});
        if(!['profile_event_ready','profile_already_applied'].includes(result.status))return result;
        const refreshed=await session.readPerformanceDashboard({workspaceRevision:result.workspace.revision,scope});
        return {...result,refreshed};
    },result=>{
        if(['profile_event_ready','profile_already_applied'].includes(result.status)){
            setProfileChange(null);setProfile(null);setStrength(null);
            setDashboard(result.refreshed?.status==='performance_dashboard_ready'?result.refreshed:null);setMessage(successMessage);
        }else if(result.reason!=='PROFILE_PERSISTENCE_RESULT_UNKNOWN')setProfileChange(null);
    },false,true);
    const loadGyms=()=>run(()=>session.readGymDashboard({workspaceRevision:screen.workspaceRevision}),result=>{
        if(result.status==='gym_registry_ready')setGymDashboard(result);
    });
    const openCalculator=(tab,contextRow=null,initialDraftLoad=null)=>run(()=>session.readGymDashboard({workspaceRevision:screen.workspaceRevision}),result=>{
        if(result.status==='gym_registry_ready')setCalculator({tab,dashboard:result,contextRow,initialDraftLoad,contextInventory:contextRow?
            workoutView.actualEntryStock?.bySlotId?.[contextRow.identity.slotId]?.plateInventory??null:null});
    });
    const reviewGymChange=choices=>run(()=>session.reviewGymChange({workspaceRevision:screen.workspaceRevision,...choices}),result=>{
        if(result.status==='gym_registry_review')setGymChange(result);
    });
    const acceptGymChange=()=>run(()=>session.acceptGymChange({fingerprint:gymChange.approvalFingerprint,accepted:true}),result=>{
        if(['gym_registry_update_ready','gym_registry_already_applied'].includes(result.status)){
            setGymDashboard(result.dashboard?.status==='gym_registry_ready'?result.dashboard:null);
            setGymChange(null);setPlate(null);setMessage('Equipment updated.');
        }else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setGymChange(null);
    });
    const calculatePlate=choices=>run(()=>session.reviewPlateCalculator({workspaceRevision:screen.workspaceRevision,...choices}),result=>{
        setPlate({...result,gymId:choices.gymId,stockId:choices.stockId});
    });
    const loadInjuries=()=>run(()=>session.readInjuryDashboard({workspaceRevision:screen.workspaceRevision}),result=>{
        if(result.status==='injury_dashboard_ready')setInjuries(result);
    });
    const reviewInjuryChange=choices=>run(()=>session.reviewInjuryChange({workspaceRevision:screen.workspaceRevision,...choices}),result=>{
        if(result.status==='injury_change_review')setInjuryChange(result);
    });
    const acceptInjuryChange=()=>run(()=>session.acceptInjuryChange({fingerprint:injuryChange.approvalFingerprint,accepted:true}),result=>{
        if(['injury_event_ready','injury_already_applied'].includes(result.status)){
            setInjuries(result.dashboard);setInjuryChange(null);setMessage('Injury journal updated.');
        }else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setInjuryChange(null);
    });
    const reviewInjuryAdjustment=choices=>run(()=>session.reviewInjuryWorkoutChange({workspaceRevision:screen.workspaceRevision,...choices}),result=>{
        if(result.status==='injury_adjustment_review')setInjuryAdjustment(result);
    });
    const acceptInjuryAdjustment=()=>run(()=>session.acceptInjuryWorkoutChange({fingerprint:injuryAdjustment.approvalFingerprint,accepted:true}),result=>{
        if(['injury_adjustment_ready','injury_adjustment_already_applied'].includes(result.status)){
            setInjuries(result.dashboard);setInjuryAdjustment(null);setMessage('Reviewed workout adjustment applied.');
        }else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setInjuryAdjustment(null);
    });
    const loadWorkoutNotes=(workoutId,exerciseId=null)=>run(()=>session.readWorkoutNotes({
        workspaceRevision:screen.workspaceRevision,workoutId,exerciseId}),result=>{
        if(result.status==='workout_notes_ready')setWorkoutNotes(result);
    });
    const loadAlternatives=(weekId,dayId,slotId,gymId=null,fromToday=false)=>{
        session.invalidateStartReview();session.invalidatePlanSettingsReview?.();
        setAlternativesFromToday(fromToday);setPage('Alternatives');setAlternatives(null);setSettingsReview(null);setPreview(null);
        if(fromToday){setEquipment(null);setArchivedReview(null);setArchivedLoads({});}
        void run(()=>session.readExerciseAlternatives({workspaceRevision:screen.workspaceRevision,weekId,dayId,slotId,gymId}),result=>{
            if(result.status==='swap_review_ready')setAlternatives(result);
        });
    };
    const reviewAlternative=exerciseId=>run(()=>session.reviewSavedExerciseSwap({
        workspaceRevision:alternatives.workspaceRevision,weekId:alternatives.weekId,dayId:alternatives.dayId,
        slotId:alternatives.slotId,gymId:alternatives.gymId,exerciseId}),result=>{
        if(result.status==='operation_review')setSettingsReview(result);
    });
    const openManualAmplifier=(slotId,type,straightOnly=false)=>{
        session.invalidateManualAmplifierReview();setManualAmplifierReview(null);setAmplifierRetry(false);
        void run(()=>session.reviewManualAmplifier({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,slotId,type,straightOnly}),result=>{
            if(straightOnly&&result.status!=='manual_amplifier_hold_review')setMessage('Straight-set review is unavailable. Your logged sets are unchanged.');
            else if(['manual_amplifier_review','manual_amplifier_hold_review'].includes(result.status))setManualAmplifierReview(result);
            else if(result.reason==='MANUAL_AMPLIFIER_SUSPENDED_PENDING_REENTRY')
                setMessage('Keep straight sets for now. Extra work is paused after an adverse response on this equipment.');
            else if(result.reason==='MANUAL_AMPLIFIER_HISTORY_REVIEW_REQUIRED')
                setMessage('The previous amplifier history needs review before another extension. Your completed sets are unchanged.');
        });
    };
    const acceptManualAmplifier=()=>run(()=>session.acceptManualAmplifier({review:manualAmplifierReview,accepted:true}),result=>{
        if(result.status==='training_ready'){setRailSlot(manualAmplifierReview.slotId);setManualAmplifierReview(null);setMessage(manualAmplifierReview.status==='manual_amplifier_hold_review'?'Straight sets recorded. You can report fatigue and discomfort after finishing.':'Amplifier started from your final working set.');}
        else if(result.reason==='PERSISTENCE_RESULT_UNKNOWN')setAmplifierRetry(true);
        else setManualAmplifierReview(null);
    });
    const openSupplementalSet=slotId=>{
        setSupplementalSetReview(null);
        void run(()=>session.reviewLiveSetAddition({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,slotId}),result=>{
            if(result.status==='live_set_addition_review')setSupplementalSetReview(result);
        });
    };
    const acceptSupplementalSet=()=>run(()=>session.acceptLiveSetAddition({review:supplementalSetReview,accepted:true}),result=>{
        if(result.status==='training_ready'){setRailSlot(supplementalSetReview.slotId);setSupplementalSetReview(null);setMessage('Additional set added for this workout.');}
        else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setSupplementalSetReview(null);
    });
    const removeSupplementalSet=rowId=>run(()=>session.removeLiveSet({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,rowId,accepted:true}));
    const openLiveAddition=()=>{
        setWorkoutAddition(null);setWorkoutAdditionReview(null);
        void run(()=>session.readLiveAdditionOptions({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision}),result=>{
            if(result.status==='live_addition_options_ready')setWorkoutAddition(result);
        });
    };
    const reviewLiveAddition=choice=>run(()=>session.reviewLiveExerciseAddition({workspaceRevision:workoutAddition.workspaceRevision,
        workoutRevision:workoutAddition.workoutRevision,choice}),result=>{
        if(result.status==='live_exercise_addition_review')setWorkoutAdditionReview(result);
    });
    const acceptLiveAddition=()=>run(()=>session.acceptLiveExerciseAddition({workspaceRevision:workoutAddition.workspaceRevision,
        review:workoutAdditionReview,accepted:true}),result=>{
        if(result.status==='training_ready'){setRailSlot(workoutAdditionReview.identity.slotId);setWorkoutAddition(null);setWorkoutAdditionReview(null);setMessage('Exercise added to this workout.');}
        else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setWorkoutAdditionReview(null);
    });
    const openWorkoutEquipment=slotId=>{
        setPage('Workout equipment');setWorkoutEquipment(null);setWorkoutEquipmentReview(null);
        void run(()=>session.readWorkoutEquipment({workspaceRevision:screen.workspaceRevision,slotId}),result=>{
            if(result.status==='workout_equipment_ready')setWorkoutEquipment(result);
        });
    };
    const reviewWorkoutEquipment=choices=>run(()=>session.reviewWorkoutEquipment({
        workspaceRevision:workoutEquipment.workspaceRevision,workoutRevision:workoutEquipment.workoutRevision,
        slotId:workoutEquipment.slotId,...choices}),result=>{
        if(['equipment_switch_review','equipment_switch_undo_review'].includes(result.status))setWorkoutEquipmentReview(result);
    });
    const acceptWorkoutEquipment=()=>run(()=>session.acceptWorkoutEquipment({
        workspaceRevision:workoutEquipment.workspaceRevision,review:workoutEquipmentReview,accepted:true}),result=>{
        if(result.status==='training_ready'){
            setWorkoutEquipment(null);setWorkoutEquipmentReview(null);setPage('Workout');setMessage('Equipment assignment updated.');
        }else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setWorkoutEquipmentReview(null);
    });
    const openWorkoutNotes=(workoutId,exerciseId=null,slotId=null)=>{
        setFeedbackTarget(slotId?{workoutId,slotId,fromCompletion:page==='Home'}:null);
        setPage('Notes');setWorkoutNotes(null);void loadWorkoutNotes(workoutId,exerciseId);
    };
    const openCompactWorkoutNotes=(workoutId,exerciseId=null)=>{
        setFeedbackTarget(null);setWorkoutNotes(null);setCompactNotesWorkout(workoutId);
        void loadWorkoutNotes(workoutId,exerciseId);
    };
    const closeCompactWorkoutNotes=()=>{if(!busy){setCompactNotesWorkout(null);setWorkoutNotes(null);}};
    // Commit the dashboard and screen revision together. An intermediate
    // revision mismatch unmounts the whole panel, losing unrelated drafts.
    const saveWorkoutNote=choices=>run(()=>session.saveWorkoutNote({workspaceRevision:screen.workspaceRevision,
        workoutId:workoutNotes.workoutId,exerciseId:workoutNotes.exerciseId,...choices}),result=>{
        if(['training_note_ready','training_note_already_applied'].includes(result.status)){
            if(choices.action==='save'&&choices.noteId===null)setNewNoteVersion(n=>n+1);
            setWorkoutNotes(result.dashboard);setMessage('Training note saved.');
        }
    },false,true);
    const saveWorkoutFeedback=choices=>run(()=>session.saveWorkoutFeedback({workspaceRevision:screen.workspaceRevision,
        workoutId:workoutNotes.workoutId,exerciseId:workoutNotes.exerciseId,...choices}),result=>{
        if(result.status==='training_ready'){setWorkoutNotes(result.dashboard);setMessage(choices.feedback?'Exercise feedback saved.':'Exercise feedback cleared.');}
    },false,true);
    const changePage=(name,focus=null,exactWorkoutId=null,retainSettingsSearch=false,performanceScope=null,historyQuery=null)=>{
        session.invalidateStartReview();session.invalidatePlanSettingsReview?.();session.invalidateWorkoutAdvice();setWorkoutAdvice(null);session.invalidateManualAmplifierReview();setManualAmplifierReview(null);setAmplifierRetry(false);
        setPerformanceReturn(null);
        // A completion announcement belongs to the immediately saved workout, not a later corrected History view.
        if(name!=='Home'){setWorkoutCompletion(null);session.invalidateFreestyleReviews();setFreestyleDashboard(null);setFreestyleReview(null);setFreestyleRoutineReview(null);}
        if(!retainSettingsSearch){setSettingsQuery('');settingsReturnFocus.current=null;}
        setGlobalSearchOpen(false);setExerciseSearchTarget(null);setSettingsFocus(focus);
        setLibraryOpen(false);setLibraryQuery('');setLibraryExactId(null);setLibraryMode('all');setLibraryStatus('all');setLibraryPreview(null);setCalculator(null);
        setCompactNotesWorkout(null);setPage(name);if(name==='Plan'){setPlanWeek(null);setPlanSessionDetail(null);}setPreview(null);setEquipment(null);setSettingsReview(null);setArchivedReview(null);setArchivedLoads({});
        setHistoryCorrection(null);setHistoryReceiptRepair(null);setProfileChange(null);setGymChange(null);setPlate(null);setInjuryChange(null);setInjuryAdjustment(null);
        if(name==='History'&&screen){
            // Keep only the prior applied query on return from notes or another
            // destination. Re-read at the current revision; never display stale
            // rows or infer that a replaced archive has the same references.
            const prior=history;
            setHistory(null);
            void loadHistory(exactWorkoutId||historyQuery?0:prior?.offset??0,prior?.archive?.offset??0,
                historyQuery?{...historyQuery,...(exactWorkoutId?{workoutId:exactWorkoutId}:{})}:exactWorkoutId?{workoutId:exactWorkoutId}:prior?.filter??{},prior?.archive?.programId??'');
        }
        if(['Progress','Lifts','Volume'].includes(name)&&screen){setDashboard(null);void loadDashboard(name==='Volume'?null:performanceScope,name==='Volume');}
        if(name==='Strength'&&screen){setStrength(null);void loadStrength();}
        if(['Profile','Body'].includes(name)&&screen){setProfile(null);if(name==='Profile')setStrength(null);void loadProfile('lb',name==='Profile');}
        if(name==='Settings'&&focus==='exercises'&&screen){setProfile(null);void loadProfile('lb',false);}
        if(name==='Gyms'&&screen){setGymDashboard(null);void loadGyms();}
        if(name==='Recovery'&&screen){setInjuries(null);void loadInjuries();}
    };
    const overviewReady=()=>!busy&&screen&&page==='Progress'&&dashboard?.workspaceRevision===screen.workspaceRevision&&dashboard.overview?.status==='ready'&&!profileChange;
    const openOverviewScope=scopeId=>{
        if(!overviewReady()||!dashboard.scopes.some(s=>s.id===scopeId)||
            dashboard.overview.featured?.scope!==scopeId&&!dashboard.overview.recentImprovements.some(e=>e.scope===scopeId))return;
        changePage('Lifts',null,null,false,scopeId);
    };
    const openOverviewDay=date=>{
        if(!overviewReady()||!dashboard.overview.days.some(d=>d.date===date&&d.workouts>0))return;
        const scopeId=dashboard.selected?.id??null;
        changePage('History',null,null,false,null,{from:date,to:date});
        setPerformanceReturn({page:'Progress',scopeId,workoutId:null,date});
    };
    const openOverviewImprovement=eventId=>{
        if(!overviewReady())return;
        const event=dashboard.overview.recentImprovements.find(e=>e.id===eventId);
        const scope=event&&dashboard.scopes.find(s=>s.id===event.scope);
        if(!scope)return;
        const scopeId=dashboard.selected?.id??null;
        changePage('History',null,event.workoutId,false,null,{exerciseId:scope.exerciseId,equipmentScope:scope.id});
        setPerformanceReturn({page:'Progress',scopeId,workoutId:event.workoutId,overview:true});
    };
    const openPerformanceSource=(workoutId,scopeId)=>{
        if(busy||!screen||!['Progress','Lifts'].includes(page)||dashboard?.workspaceRevision!==screen.workspaceRevision||dashboard.selected?.id!==scopeId)return;
        // Source navigation is restricted to exact replay-derived chart, record or improvement evidence in the selected scope.
        if(!dashboard.strengthEvidence.some(p=>p.workoutId===workoutId)&&!Object.values(dashboard.records).some(r=>r.workoutId===workoutId)&&!dashboard.events.some(e=>e.workoutId===workoutId))return;
        changePage('History',null,workoutId,false,null,{exerciseId:dashboard.selected.exerciseId,equipmentScope:scopeId});
        setPerformanceReturn({page,scopeId,workoutId});
    };
    const openPerformanceHistory=scopeId=>{
        if(busy||!screen||!['Progress','Lifts'].includes(page)||dashboard?.workspaceRevision!==screen.workspaceRevision||dashboard.selected?.id!==scopeId)return;
        changePage('History',null,null,false,null,{exerciseId:dashboard.selected.exerciseId,equipmentScope:scopeId});
        setPerformanceReturn({page,scopeId,workoutId:null});
    };
    const inspectLibraryPlan=id=>{
        if(!screen||busy||screen.selectionLocked)return;
        setLibraryPreview(null);
        return run(()=>session.readLibraryPlan({workspaceRevision:screen.workspaceRevision,planId:id}),
            result=>setLibraryPreview(result.status==='library_plan_ready'?result:null));
    };
    const select=id=>{session.invalidateStartReview();return run(()=>session.select(id),result=>{if(result.status!=='training_screen_ready')return;setLibraryPreview(null);setLibraryOpen(false);setLibraryQuery('');setLibraryExactId(null);setLibraryMode('all');setLibraryStatus('all');setPreview(null);setEquipment(null);setComparison(null);setPlanWeek(null);setSettingsReview(null);setUndoRevision(null);setArchivedReview(null);setArchivedLoads({});});};
    const reviewEquipment=(selections=[])=>{session.invalidateStartReview();return run(()=>session.reviewEquipment({selections}),result=>{
        setEquipment(result.status==='screen_equipment_review'?result:null);setPreview(null);setArchivedReview(null);setArchivedLoads({});
    });};
    const changeEquipment=(slotId,changes)=>{
        const selections=equipment.bindings.map(b=>b.slotId===slotId?{...b.request,...changes}:b.request);
        void reviewEquipment(selections);
    };
    const changePreparationGym=gymId=>{
        if(!equipment?.bindings.length||!equipment.bindings.every(b=>b.gyms.some(g=>g.id===gymId)))return;
        // Existing exact assignments at this gym retain their variants and
        // attachments. Different physical equipment requires its own review.
        const selections=equipment.bindings.map(b=>{
            const current=b.review.binding;
            if(current?.gymId===gymId)return b.request;
            return {...b.request,gymId,equipmentInstanceId:undefined,attachmentId:undefined};
        });
        void reviewEquipment(selections);
    };
    // For unknown stock, the athlete confirms a single unit for the
    // session (individual exceptions can override it) and only actual
    // available weights. Historical load review uses the same evidence.
    const manualStockFor=(b,data,starting,authored=[])=>{
        const unit=b.review.binding.inventory.unit??(data.get(JSON.stringify(['manual-stock-unit',b.slotId]))||data.get('manualStockUnit'));
        const extra=String(data.get(JSON.stringify(['manual-stock-loads',b.slotId]))??'').split(',').map(x=>x.trim()).filter(Boolean).map(Number);
        const row=v.nextSession.session.exercises.find(e=>e.slotId===b.slotId);
        const available=[...new Set([...extra,...(starting===undefined?[]:[starting]),...authored,...(row?.prescription?.loadingMode==='bodyweight'?[0]:[])])];
        return {kind:'exact',unit,loads:available};
    };
    const validManualStock=i=>['lb','kg'].includes(i.unit)&&i.loads.length>0&&i.loads.every(n=>Number.isFinite(n)&&n>=0);
    const reviewArchived=(b,event)=>{
        session.invalidateStartReview();setArchivedReview(null);setPreview(null);
        let selection=b.request;
        if(b.review.status==='gym_binding_deferred'){
            const form=event?.currentTarget?.closest('form');
            if(!form){setMessage('Confirm available loads before reviewing archived performance.');return;}
            const data=new FormData(form),raw=data.get(b.slotId);
            const manualInventory=manualStockFor(b,data,raw===null||raw===''?undefined:Number(raw));
            if(!validManualStock(manualInventory)){setMessage('Confirm available loads and their unit before reviewing archived performance.');return;}
            selection={...selection,manualInventory};
        }
        return run(()=>session.reviewArchivedLoad({workspaceRevision:equipment.workspaceRevision,slotId:b.slotId,selection}),result=>{
            if(result.status==='staged_calibration_review')setArchivedReview(result);
            else setMessage(label(result.detail?.reason??result.reason??'Archived load unavailable'));
        });
    };
    const acceptArchived=()=>run(()=>session.acceptArchivedLoad({accepted:true,fingerprint:archivedReview.approvalFingerprint}),result=>{
        if(result.status==='staged_calibration_binding_ready'){
            const slot=archivedReview.proposal.slotId;
            setArchivedLoads(old=>({...old,[slot]:{load:result.binding.calibrationLoad,fingerprint:result.approvalFingerprint}}));
            setArchivedReview(null);
        }
    });
    const reviewStart=event=>{
        event.preventDefault();
        session.invalidateStartReview();setPreview(null);setArchivedReview(null);
        const data=new FormData(event.currentTarget);
        const calibrations=equipment.bindings.flatMap(b=>{
            const v=data.get(b.slotId);
            const initialTop=equipment.bindings.some(x=>x.slotId===b.slotId)&&data.get(JSON.stringify(['initial-top-set',b.slotId]))==='yes';
            return v===null||v===''?[]:[{slotId:b.slotId,load:Number(v),...(initialTop?{kind:'initial_top_set'}:{})}];
        });
        const manualTargets=v.nextSession.session.exercises.filter(e=>requiresManualPrescriptionReview(e.prescription)).map(e=>({
            slotId:e.slotId,targets:Array.from({length:e.sets},(_,i)=>{
                const position=i+1,field=name=>data.get(manualField(e.slotId,position,name));
                const load=field('load'),common=calibrations.find(c=>c.slotId===e.slotId)?.load;
                return {position,load:e.prescription.loadingMode==='bodyweight'?0:load===null||load===''?common??null:Number(load),
                    reps:field('reps')===null||field('reps')===''?null:Number(field('reps')),
                    rir:field('rir')===null||field('rir')===''?null:Number(field('rir'))};
            })}));
        if(manualTargets.some(m=>m.targets.some(t=>!Number.isFinite(t.load)||!Number.isSafeInteger(t.reps)||!Number.isSafeInteger(t.rir)))){
            setMessage('Enter a starting load or individual set loads for every saved manual prescription.');return;
        }
        const selections=equipment.bindings.map(b=>{
            if(b.review.status!=='gym_binding_deferred')return b.request;
            const starting=calibrations.find(c=>c.slotId===b.slotId)?.load;
            const authored=manualTargets.find(m=>m.slotId===b.slotId)?.targets.map(t=>t.load)??[];
            return {...b.request,manualInventory:manualStockFor(b,data,starting,authored)};
        });
        if(selections.some(s=>s.manualInventory&&!validManualStock(s.manualInventory))){
            setMessage('Confirm actual available weights and their unit for equipment that was not configured.');return;
        }
        const duration=data.get('sessionDuration');
        const maximumMinutes=duration===null||duration===''?null:Number(duration==='custom'?data.get('customSessionMinutes'):duration);
        if(maximumMinutes!==null&&(!Number.isSafeInteger(maximumMinutes)||maximumMinutes<10||maximumMinutes>150)){
            setMessage('Choose a session length from 10 to 150 minutes. Your workout has not started.');return;
        }
        void run(()=>session.reviewStart({workspaceRevision:equipment.workspaceRevision,calibrations,maximumMinutes,manualTargets,manualUnit:data.get('unconfiguredLoadUnit')||'lb',
            equipmentContext:{planId:equipment.planId,sessionId:equipment.sessionId,today:equipment.today},
            selections}),
            result=>{
                setPreview(result.status==='workout_start_review'?result:null);
                if(result.reason==='EXACT_MANUAL_PRESCRIPTION_REVIEW_REQUIRED'||result.reason==='LOAD_REVIEW_REQUIRED'){
                    const reason=result.detail?.reviewed?.reason,slot=result.detail?.slotId;
                    const binding=equipment.bindings.find(b=>b.slotId===slot);
                    const name=binding?planExerciseName(v.plan,binding.exerciseId):label(slot??'Workout');
                    const limit=result.detail?.reviewed?.detail;
                    if(reason==='BOUNDARY_LOAD_REQUIRES_CALIBRATION'&&Number.isInteger(limit?.ceiling)){
                        const weight=n=>(n/100)+' '+limit.unit;
                        const range=limit.sharedLimits??limit;
                        const stock=[range.stockBelow,range.stockAbove].filter(Number.isInteger).map(weight).join(' and ');
                        const subject=limit.sharedLimits?'The same weight across sets':'Set '+limit.position;
                        const conflict=range.minimum>range.ceiling;
                        setMessage(name+' · '+subject+' requires at least '+weight(range.minimum)+' to retain the verified load and allows at most '+weight(range.ceiling)+'. '+
                            (limit.linkedTopBackoff?'Top and backoff weights must also work together. ':'')+
                            (conflict?'These limits do not overlap. Adding another available weight cannot resolve this prescription. Workout not started. Review the prescription and verified training evidence.':
                            (stock?'Nearby registered settings: '+stock+'. ':'')+'Workout not started. Review the available weights for this equipment. Register a setting only if the equipment supports it, then review the workout again.'));
                    }else setMessage((slot?label(slot)+' · ':'')+label(reason??result.reason));
                }
                if(result.reason==='EXACT_SHORT_SESSION_REVIEW_REQUIRED'){
                    const d=result.detail;
                    setMessage(label(d?.reason??result.reason)+(d?.detail?.requiredSeconds!==undefined?
                        ' · protected work requires approximately '+Math.ceil(d.detail.requiredSeconds/60)+' minutes. Choose a longer session.':''));
                }
            },false,true);
    };
    const event=(type,rowId,actual)=>run(()=>session.event({workspaceRevision:screen.workspaceRevision,
        workoutRevision:active.revision,type,rowId,actual}),result=>{
        if(type==='finish'&&result.status==='training_ready'){
            if(result.reason==='WORKOUT_COMPLETED'){
                const reports=active.rows.filter(row=>row.kind==='working'&&
                    active.events.some(e=>e.type==='record_manual_amplifier_hold'&&e.review.baseRowId===row.id))
                    .map(({identity})=>({slotId:identity.slotId,exerciseId:identity.exerciseId,missing:['fatigue','discomfort']}));
                setWorkoutCompletion({workoutId:active.workoutId,performance:result.performance??null,reports});
            }
            setPage('Home');setPreview(null);setEquipment(null);
        }
    });
    const editManualWarmup=warmupChange=>run(()=>session.event({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,type:'edit_manual_warmup',warmupChange}));
    const editWorkoutTarget=(rowId,target)=>run(()=>session.event({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,type:'edit_pending',rowId,target}));
    const loadWorkoutAdvice=slotId=>run(()=>session.reviewWorkoutAdvice({workspaceRevision:screen.workspaceRevision,
        workoutRevision:active.revision,slotId}),result=>{
        if(result.status==='workout_advice_ready')setWorkoutAdvice(result);
    });
    const acceptWorkoutAdvice=(kind,adviceId)=>run(()=>session.acceptWorkoutAdvice({workspaceRevision:screen.workspaceRevision,
        workoutRevision:active.revision,kind,adviceId,accepted:true}),result=>{
        if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setWorkoutAdvice(null);
    });
    const adjustRest=(remainingSeconds,dismiss=false,control)=>run(()=>session.adjustRest({workspaceRevision:screen.workspaceRevision,
        workoutRevision:active.revision,timer:active.timer,remainingSeconds,dismiss,control}));
    const recover=choice=>run(()=>session.recoverClock({workspaceRevision:screen.workspaceRevision,
        workoutRevision:active.revision,choice,accepted:true}));
    const v=screen?.view,next=v?.nextSession;
    // The selected plan's calendar is the authority for the Today strip
    // and its date heading. Keep the local-clock fallback for no-plan Home.
    const calendarDay=dayNumber(v?.calendar?.today);
    const todayHeading=calendarDay===null?new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}):
        new Date(calendarDay*86400000).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'});

    const currentEquipment=equipment?.workspaceRevision===screen?.workspaceRevision&&
        equipment?.planId===screen?.selectedPlanId&&equipment?.sessionId===v?.calendar?.next?.id&&
        equipment?.today===v?.calendar?.today&&v?.canStart===true?equipment:null;
    const currentPreview=preview?.request?.expectedWorkspaceRevision===screen?.workspaceRevision&&
        preview?.request?.planId===screen?.selectedPlanId&&preview?.request?.sessionId===v?.calendar?.next?.id&&
        preview?.request?.today===v?.calendar?.today&&v?.canStart===true?preview:null;
    // A blocked load review belongs next to the submit control, not
    // at the bottom of an unrelated scroll region.
    const startLoadIssue=currentEquipment&&page==='Home'&&!active&&message.includes('Workout not started')?message:null;
    const startLoadIssueRef=useRef(null);
    useEffect(()=>{
        if(startLoadIssue&&startLoadIssueRef.current){
            startLoadIssueRef.current.focus({preventScroll:true});
            startLoadIssueRef.current.scrollIntoView({block:'center',behavior:'instant'});
        }
    },[startLoadIssue]);
    const week=v?.plan.weeks.find(w=>w.id===(planWeek??next?.weekId))??v?.plan.weeks.at(-1);
    const programScopeKey=v?.plan.id+':'+week?.id;
    const focusedProgramDay=programDayScope?.key===programScopeKey&&week?.sessions.some(s=>s.dayId===programDayScope.day)?programDayScope.day:null;
    const programExerciseScopeKey=programScopeKey+':'+focusedProgramDay;
    const focusedProgramSlot=programExerciseScope?.key===programExerciseScopeKey&&week?.sessions.find(s=>s.dayId===focusedProgramDay)?.exercises.some(e=>e.slotId===programExerciseScope.slot)?programExerciseScope.slot:null;
    const compared=comparison?.workspaceRevision===screen?.workspaceRevision&&comparison?.planId===screen?.selectedPlanId?comparison:null;
    const reviewComparison=blockIds=>run(()=>session.comparePlan({workspaceRevision:screen.workspaceRevision,...(Array.isArray(blockIds)?{blockIds}:{})}),result=>{
        setComparison(result.status==='plan_comparison_ready'?result:null);
    });
    const programReviewReturn=useRef(null);
    const reviewSettings=values=>{
        if(page==='Program'&&['edit_program_prescription','edit_program_rest','reorder_exercises','edit_exercise_pair'].includes(values.kind)){
            const root=trainingRoot.current,trigger=document.activeElement;
            programReviewReturn.current={scroll:root?.scrollTop??0,trigger:root?.contains(trigger)?trigger:null};
        }
        setSettingsReview(null);
        return run(()=>session.reviewPlanSettings({workspaceRevision:screen.workspaceRevision,...values}),result=>{
            if(result.status==='operation_review')setSettingsReview(result);
            else if(values.kind==='remove_planned_deload'){
                const reasonText={
                    INTERIOR_DELOAD_STRICT_SCHEDULE_REVIEW_REQUIRED:'This recovery block is linked to strict dates. Removing it needs a separate schedule review.',
                    INTERIOR_DELOAD_VERIFIED_RECIPE_REQUIRED:'The saved construction cannot be verified. Keep the recovery block until a verified mapping is available.',
                    INTERIOR_DELOAD_EXACT_PHASE_MAPPING_REQUIRED:'The saved phase mapping does not match these weeks.',
                    INTERIOR_DELOAD_RECONSTRUCTION_UNRESOLVED:'The shortened cycle cannot satisfy its original programming constraints.',
                    INTERIOR_DELOAD_PRODUCTIVE_CHANGE_REVIEW_REQUIRED:'Removing this recovery block would change later prescriptions. A separate programming review is required.',
                    INTERIOR_DELOAD_PREFIX_AUDIT_CHANGED:'The earlier training audit would change. This removal is not supported.',
                    DELOAD_REMOVAL_PROTECTED_WORK:'The affected weeks contain protected, issued or specialized training.',
                    DELOAD_REMOVAL_RECORDED_ACTIVITY:'The affected weeks contain recorded training or schedule activity.',
                    DELOAD_REMOVAL_REQUIRES_DEPENDENCY_REVIEW:'This cycle has dependencies requiring a separate review.',
                    DELOAD_REMOVAL_CALENDAR_OR_HISTORY_CONFLICT:'The proposed calendar or history cannot be validated.',
                    ACTIVE_WORKOUT_LOCK:'Finish or resolve your active workout before reviewing removal.'
                };
                setMessage((reasonText[result.reason]??'This recovery block cannot be safely removed with the current plan.')+' No changes were saved.');
            }
            else if(values.kind==='future_intent'&&result.reason==='NO_FUTURE_INTENT_CHANGE')
                setMessage(v?.plan?.futureBlockIntent?'These values match your current training preferences. Your saved draft is still pending. To remove it, choose Review discarding draft.':'These values match your current training preferences. There are no new changes to save.');
            else if(values.kind==='future_intent'&&result.reason==='FUTURE_INTENT_DRAFT_UNCHANGED')
                setMessage('This draft is already saved. No changes were made. Review future training limits at the completed block boundary.');
        });
    };
    const reviewNextBlock=(userDirectedChanges=[])=>{
        setSettingsReview(null);
        return run(()=>session.reviewNextBlock({workspaceRevision:screen.workspaceRevision,userDirectedChanges}),result=>{
            if(result.status==='renewal_review_ready'){
                setSettingsReview(result.review);setMessage(result.action==='review_evidence_maintenance'?'Review one unchanged productive week to collect the second comparable week of training. No adaptive increase is authorized.':'Review '+label(result.action.replace(/^review_/,''))+' before continuing.');
            }else {
                const assessment=result.detail?.assessment??result.detail;
                const reason=result.detail?.review?.reason??result.reason;
                const messages={
                    RECOVERY_EXIT_EVIDENCE_INSUFFICIENT:'The completed recovery week does not yet support a return to productive training. Review your actual performance and any interruptions. No new workouts or loads were saved.',
                    COMPLETE_RECOVERY_AND_BASELINE_RECEIPTS_REQUIRED:'The recovery and productive weeks need complete verified training records before restoration. Your existing history is unchanged.',
                    PAIN_REPORTED:'Pain was recorded during training. Review your discomfort before continuing; Coach has not issued a new block.',
                    AUTOMATIC_RECOVERY_UNRESOLVED:'The engine could not construct an exact recovery or restoration within your saved training constraints. No new program was saved.',
                    COACH_WORKOUT_RECEIPT_REPAIR_REQUIRED:'The recorded workout evidence needs review before Coach can use it. Your training is unchanged.',
                    ATHLETE_OR_EVIDENCE_REVIEW_REQUIRED:'Coach needs more verified training evidence or your explicit review before continuing. No new programming was saved.'
                };
                setMessage(messages[assessment?.reason]??messages[reason]??label(reason??'Renewal requires review'));
            }
        });
    };
    const reviewFutureBoundary=()=>{
        setSettingsReview(null);
        return run(()=>session.reviewFutureIntentBoundary({workspaceRevision:screen.workspaceRevision}),result=>{
            if(result.status==='operation_review')setSettingsReview(result);
            else{
                const reasons={FUTURE_INTENT_PAIRED_ACTUAL_EVIDENCE_REQUIRED:'Complete comparable paired training before changing its future limits. The saved draft is unchanged.',FUTURE_SUPERSET_PAIR_REVIEW_REQUIRED:'Existing pairing or specialized programming requires a separate review before changing superset eligibility. Your saved draft is unchanged.',FUTURE_SUPERSET_ACTUAL_EVIDENCE_REQUIRED:'Complete comparable productive training before changing superset eligibility. Your saved draft is unchanged.',FUTURE_INTENT_DEFERRED_FOR_COACH_REVIEW:'Review the next training block first. Your training evidence requires a separate coaching decision; the saved draft has not been applied.',FUTURE_INTENT_DEFERRED_FOR_VOLUME_EXPERIMENT:'Review the active volume experiment before applying future limits. The saved draft is unchanged.',FUTURE_INTENT_EXISTING_ROSTER_CONFLICT:'These limits conflict with the current exercise roster. Review different limits or a separate future programming change. The saved draft is unchanged.',FUTURE_INTENT_INCOMPATIBLE_VISIT_LIMIT:'The exercise limit conflicts with the required visits. Review a different limit. The saved draft is unchanged.',STALE_FUTURE_INTENT_DRAFT:'Your training preferences have changed since this draft was saved. Review and save a new draft before applying it.'};
                if(['FUTURE_INTENT_RETAINED_CAPACITY_CONFLICT','FUTURE_INTENT_EXISTING_ROSTER_CONFLICT'].includes(result.reason)&&Array.isArray(result.detail?.conflicts)&&result.detail.conflicts.length){
                    const details=result.detail.conflicts.map(c=>label(c.dayId)+': '+(c.field==='minutes'
                        ?'needs '+Math.ceil(c.required/60)+' min, limit '+Math.floor(c.available/60)+' min'
                        : 'needs '+c.required+(c.field==='barbellCap'?' barbell exercises':' exercises')+', limit '+c.available));
                    setMessage('The retained workouts do not fit these limits. '+details.join('; ')+'. No workouts or sets were reduced. Your saved draft is unchanged.');
                }else setMessage(reasons[result.reason]??label(result.reason??'Future training requires review'));
            }
        });
    };
    const reviewFutureTopology=futureTopology=>{
        setSettingsReview(null);
        return run(()=>session.reviewFutureTopology({workspaceRevision:screen.workspaceRevision,futureTopology}),result=>{
            if(result.status==='operation_review')setSettingsReview(result);
            else setMessage(label(result.reason??'Future programming requires review'));
        });
    };
    const reviewCreation=choices=>{
        setSettingsReview(null);setBuilderFailure(null);
        return run(()=>session.reviewCreatePlan({workspaceRevision:screen.workspaceRevision,...choices}),result=>{
            if(result.status==='operation_review')setSettingsReview(result);
            else{
                const report=describeBuilderConstructionFailure(result);
                setBuilderFailure({key:JSON.stringify(choices),report,refusal:describeBuilderReviewRefusal(result)});
            }
        });
    };
    const reviewReconstruction=(operation,migrationChoices,fromWeekId)=>{
        setSettingsReview(null);
        return run(()=>session.reviewReconstruction({workspaceRevision:screen.workspaceRevision,operation,migrationChoices,fromWeekId,
            ...(['restart','duplicate','restart_archived'].includes(operation)?{calendar:{mode:'flexible'}}:{})}),result=>{
            if(result.status==='operation_review')setSettingsReview(result);
            else if(result.status==='operation_unchanged'&&result.evidence?.kind==='renewed_ordinary_round_reconstructed')
                setMessage(label(operation)+': already up to date. Reconstructed '+result.evidence.workingSets+' working sets from the verified completed predecessor. No changes saved.');
            else if(result.status==='operation_unchanged'&&result.evidence?.kind==='renewed_native_phase_reconstructed')
                setMessage(label(operation)+': already up to date. Reconstructed the reviewed '+phaseTitle(result.evidence.phase)+' block ('+result.evidence.workingSets.join(' / ')+' weekly working sets) from the verified completed evidence. No changes saved.');
            else if(result.status==='operation_unchanged'&&result.evidence?.kind==='saved_automatic_recipe_reconstructed')
                setMessage(label(operation)+': verified reconstruction of '+result.evidence.weeks+' weeks, '+result.evidence.sessions+' sessions and '+result.evidence.workingSets+' working sets. Exact saved prescriptions and audits match. No changes saved.');
            else if(result.status==='operation_unchanged')setMessage(label(operation)+': already up to date. No programming changes were needed or saved.');
            else if(result.reason==='SAVED_CONSTRUCTION_STALE')setMessage('The saved construction no longer matches the current program. Your training is unchanged; a verified reconstruction mapping is required before '+label(operation)+'.');
        });
    };
    const applySettings=(queuedConsent={})=>{
        const creating=CREATION_OPERATIONS.includes(settingsReview.proposal.operation);
        return run(()=>{
            if(creating&&builderDraft){
                // Match a committed plan after an interrupted Apply. There is
                // no stored approval and reopening always requires a new review.
                const value={...builderDraft,applyingPlanId:settingsReview.proposal.plan.id};
                builderDraftStore?.write(value);
                setDraftState({session,value});
            }
            return session.acceptPlanSettings({accepted:true,fingerprint:settingsReview.approvalFingerprint,...queuedConsent});
        },result=>{
            if(['transaction_committed','transaction_already_applied'].includes(result.status)){
                setUndoRevision(result.workspace.revision);setSettingsReview(null);setComparison(null);setBuilderOpen(false);
                if(creating)resetBuilderDraft();
            }else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setSettingsReview(null);
        });
    };
    const undoSettings=()=>run(()=>session.undoPlanSettings({accepted:true,workspaceRevision:screen.workspaceRevision}),result=>{
        if(['transaction_undone','transaction_already_applied'].includes(result.status)){
            setUndoRevision(null);setSettingsReview(null);setComparison(null);
        }
    });
    const visibleSettings=settingsReview?.proposal.workspaceRevision===screen?.workspaceRevision&&
        (settingsReview?.proposal.sourcePlanId===screen?.selectedPlanId||settingsReview?.proposal.sourcePlanId===null)?settingsReview:null;
    const reconstruction=visibleSettings&&['optimize','refresh','restart','duplicate','restart_archived','create_program','create_cycle','create_continuous','advance_continuous','advance_legacy_queued_round','advance_future_intent','advance_future_topology'].includes(visibleSettings.proposal.operation);
    const removalReview=visibleSettings?.proposal.operation==='remove_planned_deload';
    const volumeDecisionReview=visibleSettings?.proposal.operation==='resolve_volume_experiment';
    const queuedReview=visibleSettings?.proposal.operation==='advance_legacy_queued_round';
    // Reviews can appear below a long cycle or builder. Move focus once
    // per proposal, after command completion, without changing plan state.
    const pairEditReview=visibleSettings?.proposal.operation==='edit_exercise_pair';
    const orderEditReview=visibleSettings?.proposal.operation==='reorder_exercises';
    const restEditReview=visibleSettings?.proposal.operation==='edit_program_rest';
    const prescriptionEditReview=visibleSettings?.proposal.operation==='edit_program_prescription';
    const workoutReviewPreferences=visibleSettings?.proposal.operation==='configure_workout_reviews';
    const showSettingsReview=['Program','Coach'].includes(page)||pairEditReview&&['Home','Plan'].includes(page)||workoutReviewPreferences&&page==='Settings';
    const focusedProgramReview=page==='Program'&&!creatingPlan&&!!(prescriptionEditReview||restEditReview||orderEditReview||pairEditReview);
    const cancelPlanReview=()=>{session.invalidatePlanSettingsReview?.();setSettingsReview(null);};
    const wasFocusedProgramReview=useRef(false);
    useEffect(()=>{
        if(focusedProgramReview){wasFocusedProgramReview.current=true;return;}
        if(!wasFocusedProgramReview.current||busy)return;
        wasFocusedProgramReview.current=false;
        const saved=programReviewReturn.current;programReviewReturn.current=null;
        if(page!=='Program'||!saved)return;
        const root=trainingRoot.current;
        if(root){root.scrollTop=saved.scroll;
            const trigger=saved.trigger;
            if(trigger?.isConnected&&!trigger.disabled&&root.contains(trigger))trigger.focus({preventScroll:true});
            else root.querySelector('[data-program-section="week"]')?.focus({preventScroll:true});
        }
    },[focusedProgramReview,busy,page]);
    const visibleReviewId=showSettingsReview?visibleSettings?.approvalFingerprint:null;
    useEffect(()=>{
        if(!visibleReviewId||busy)return;
        const anchor=reviewAnchor.current,root=trainingRoot.current;
        if(!anchor||!root)return;
        anchor.focus({preventScroll:true});
        const chrome=root.querySelector('.wpb-rewrite-chrome');
        // Keep the entire review heading above its focused region. On a
        // narrow handset aligning only the body hides the first title line
        // underneath the sticky app bar. Focus stays on the review region.
        const surface=anchor.closest('section.wpb-rewrite-card')??anchor;
        const offset=surface.getBoundingClientRect().top-root.getBoundingClientRect().top;
        root.scrollTop=Math.max(0,root.scrollTop+offset-(chrome?.getBoundingClientRect().height??0)-12);
    },[visibleReviewId,busy]);
    const lastPlanWeek=v?.plan.weeks.at(-1);
    const finalRecovery=lastPlanWeek?.phase==='recovery'&&v.plan.weeks.some(w=>w.blockId!==lastPlanWeek.blockId)&&
        v.plan.weeks.filter(w=>w.blockId===lastPlanWeek.blockId).every(w=>w.phase==='recovery'&&w.status==='planned')&&
        !v.plan.continuous&&!v.plan.archivedBlocks?.length&&!v.plan.peakEvent&&!v.plan.legacyPercentageMigration&&
        !v.plan.trainingMaxBases?.length&&!v.plan.percentageRecalibrations?.length;
    const selectedPlan=screen?.library?.find(p=>p.id===screen.selectedPlanId);
    // The existing Freestyle review owns this decision until confirm/cancel.
    // Keep navigation available (and its existing consent invalidation), but
    // remove competing Today actions from the current task surface.
    const focusedFreestyleReview=page==='Home'&&!active&&!!screen&&freestyleDashboard?.workspaceRevision===screen.workspaceRevision&&!!(freestyleReview||freestyleRoutineReview);
    const focusedScheduledReview=page==='Home'&&!active&&!!currentPreview;
    const focusedGymReview=page==='Gyms'&&gymChange?.proposal.workspaceRevision===screen?.workspaceRevision&&!!gymChange;
    const focusedScheduledPreparation=page==='Home'&&!active&&!!currentEquipment&&!focusedScheduledReview;
    const focusedHomeReview=focusedFreestyleReview||focusedScheduledReview||focusedScheduledPreparation;
    const scheduledReviewAnchor=useRef(null),scheduledPreparationAnchor=useRef(null),returnToPreparation=useRef(false),preparationFocused=useRef(false);
    const cancelScheduledReview=()=>{session.invalidateStartReview();returnToPreparation.current=true;setPreview(null);};
    const cancelScheduledPreparation=()=>{session.invalidateStartReview();returnToPreparation.current=false;setPreview(null);setEquipment(null);setArchivedReview(null);setArchivedLoads({});setMessage('');};
    useEffect(()=>{
        if(!focusedScheduledPreparation)preparationFocused.current=false;
        if(busy)return;
        const focusPreparation=focusedScheduledPreparation&&(!preparationFocused.current||returnToPreparation.current);
        const anchor=focusedScheduledReview?scheduledReviewAnchor.current:focusPreparation?scheduledPreparationAnchor.current:null;
        if(!anchor)return;
        if(focusPreparation)preparationFocused.current=true;
        returnToPreparation.current=false;
        const root=trainingRoot.current,chrome=root?.querySelector('.wpb-rewrite-chrome');
        anchor.focus({preventScroll:true});
        if(root)root.scrollTop=Math.max(0,root.scrollTop+anchor.getBoundingClientRect().top-root.getBoundingClientRect().top-(chrome?.getBoundingClientRect().height??0)-12);
    },[focusedScheduledReview,focusedScheduledPreparation,busy,page]);
    const name=selectedPlan?.name;
    const blocks=v?[...new Set(v.plan.weeks.map(w=>w.blockId))].map(blockId=>{
        const weeks=v.plan.weeks.filter(w=>w.blockId===blockId);
        return {id:blockId,phase:weeks[0].phase,weeks};
    }):[];
    const allInteriorRecoveryBlocks=blocks.filter((b,i)=>i>0&&i<blocks.length-1&&b.phase==='recovery');
    const interiorRecoveryBlocks=v&&!v.plan.continuous&&!v.plan.archivedBlocks?.length&&!v.plan.peakEvent&&!v.plan.legacyPercentageMigration&&
        !v.plan.trainingMaxBases?.length&&!v.plan.percentageRecalibrations?.length&&(!v.plan.calendar||v.plan.calendar.mode==='flexible')&&v.plan.constructionRecipe?
        allInteriorRecoveryBlocks.filter(b=>v.plan.weeks.slice(v.plan.weeks.findIndex(w=>w.blockId===b.id)).every(w=>w.status==='planned')):[];
    const selectedBlock=blocks.find(b=>b.id===week?.blockId);
    const originalPlan=v&&page==='Plan'?projectOriginalPlan(v,name,sessionName,id=>planExerciseName(v.plan,id),phaseTitle,phasePurpose):null;
    const selectedVolume=useMemo(()=>page==='Plan'&&week?projectOriginalWeekVolume(week,planCustomCatalog(v.plan,EXERCISES)):null,[page,week,v?.plan?.customCatalogSnapshots]);
    const libraryExpanded=libraryOpen||!selectedPlan;
    const libraryTerms=libraryQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const libraryModeName=p=>p.mode?.status!=='mode_ready'?'Mode requires review':p.mode.mode==='continuous'?p.mode.presetTitle:p.mode.mode==='fixed_cycle'?'Training cycle':'Fixed program';
    const libraryStatusName=p=>p.issuedWeeks>0?'In progress':p.plannedWeeks>0?'Unissued weeks available':p.completedWeeks===p.weeks?'Current block completed':'Status requires review';
    const listedPlans=(screen?.library??[]).filter(p=>
        (!libraryExactId||p.id===libraryExactId)&&
        (libraryMode==='all'||(p.mode?.status==='mode_ready'?p.mode.mode:'unresolved')===libraryMode)&&
        (libraryStatus==='all'||libraryStatus==='remaining'&&p.plannedWeeks+p.issuedWeeks>0||libraryStatus==='completed'&&p.completedWeeks===p.weeks)&&
        libraryTerms.every(term=>[p.name,p.split?label(p.split):'',p.weeks+' weeks',libraryModeName(p)].join(' ').toLowerCase().includes(term)));
    const compareProgramNames=(a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id);
    if(libraryOrder==='name')listedPlans.sort(compareProgramNames);
    if(libraryOrder==='current')listedPlans.sort((a,b)=>Number(b.id===screen.selectedPlanId)-Number(a.id===screen.selectedPlanId)||compareProgramNames(a,b));
    if(libraryOrder==='remaining')listedPlans.sort((a,b)=>(b.plannedWeeks+b.issuedWeeks)-(a.plannedWeeks+a.issuedWeeks)||compareProgramNames(a,b));
    const settingsPanel=page==='Settings'&&Object.hasOwn(SETTINGS_TITLES,settingsFocus)?settingsFocus:null;
    const fromSettingsDirectory=['Gyms','Recovery','Data'].includes(page)&&settingsFocus==='directory';
    const openSettingsSection=(key,retainSearch=false)=>{
        const destination={gyms:'Gyms',injuries:'Recovery',data:'Data'}[key];
        if(destination)changePage(destination,'directory',null,retainSearch);
        else if(Object.hasOwn(SETTINGS_TITLES,key))changePage('Settings',key,null,retainSearch);
    };
    // Search is presentation-only. It uses the same verified screen and
    // canonical discovery projections as the existing destinations.
    const searchAvailable=!!screen&&!active&&!busy&&!creatingPlan&&!visibleSettings&&!profileChange&&!historyCorrection&&!gymChange&&!injuryChange&&!injuryAdjustment&&!archivedReview&&!preview&&!equipment;
    const searchPlaces=[
        ['Home','Today','Next workout and current training week','home workout'],
        ['Plan','Plan','Saved training weeks and volume','schedule calendar'],
        ['Program','Program and cycles','Manage training and create a plan','optimize refresh'],
        ['Progress','Progress','Verified training overview','records performance'],
        ['History','Training history','Review completed workouts and archived references','logs sessions'],
        ['Lifts','Lift history','Exact equipment performance and records','personal records'],
        ['Volume','Training volume','Planned and observed working sets','sets muscles'],
        ['Body','Body measurements','Dated weight and measurement observations','bodyweight'],
        ['Strength','Strength standards','Lift totals and strength evidence','bench squat'],
        ['Exercises','Exercises','Browse the exercise catalog','movements'],
        ['Profile','You','Profile and training settings','profile'],
        ['Settings','Settings','Training, workout and app preferences','preferences'],
        ['Gyms','Gyms and equipment','Saved physical loading inventory','plates machines'],
        ['Recovery','Injuries and recovery','Recovery journal and reviewed adjustments','pain'],
        ['Data','Data and backup','Export or restore training data','backup import export'],
        ...(v?.mode.coaching?[['Coach','Continuous coaching','Reviewed future blocks and renewal','auto coach endless']]:[])
    ];
    const currentWorkoutSearch=workoutSearchIndex?.workspaceRevision===screen?.workspaceRevision?workoutSearchIndex:null;
    const openGlobalSearch=()=>{
        if(!searchAvailable)return;
        if(currentWorkoutSearch){setGlobalSearchOpen(true);return;}
        void run(()=>session.readWorkoutSearch({workspaceRevision:screen.workspaceRevision}),result=>{
            setWorkoutSearchIndex(result.status==='workout_search_ready'?result:null);setGlobalSearchOpen(true);
        });
    };
    const searchSources=globalSearchOpen&&searchAvailable?{
        places:searchPlaces.map(([id,name,detail,keywords])=>({id,name,detail,keywords})),
        exercises:[...new Map([
            ...(planCustomCatalog(v?.plan,EXERCISES)??EXERCISES).map(e=>[e.id,{id:e.id,name:e.name,detail:(e.equipment??[]).map(label).join(' · '),keywords:[e.id,...Object.keys(e.muscles??{})].join(' ')}]),
            ...(screen?.personalExerciseLibrary??[]).filter(e=>!e.archived).map(e=>[e.exerciseId,{id:e.exerciseId,name:e.name,detail:'Personal exercise',keywords:e.baseExerciseId}])
        ]).values()].filter(e=>!(screen?.personalExerciseLibrary??[]).some(d=>d.exerciseId===e.id&&d.archived)),
        programs:(screen?.library??[]).map(p=>({id:p.id,name:p.name,detail:(p.split?label(p.split)+' · ':'')+p.weeks+' weeks · '+(p.id===screen.selectedPlanId?'Current program':'Open in program library'),keywords:p.id+' '+libraryModeName(p)})),
        settings:SETTINGS_SECTIONS.flatMap(g=>g.rows.map(([id,name,detail])=>({id,name,detail,keywords:g.title}))),
        workouts:(currentWorkoutSearch?.workouts??[]).map(w=>({id:w.workoutId,name:label(w.dayId)+' · '+w.date,detail:w.planName+' · '+w.performed.length+' exercises performed',keywords:[w.workoutId,w.planId,...w.performed.flatMap(e=>[e.id,e.recordedName??exerciseName(e.id)])].join(' ')}))
    }:null;
    const pickGlobalSearch=({kind,id})=>{
        if(!searchAvailable)return;
        const item=searchSources?.[kind]?.find(x=>x.id===id);
        if(!item)return;
        if(kind==='places')changePage(id);
        else if(kind==='settings')openSettingsSection(id);
        else if(kind==='exercises'){changePage('Exercises');setExerciseSearchTarget({exerciseId:id});}
        else if(kind==='workouts')changePage('History',null,id);
        else if(kind==='programs'){
            if(id===screen.selectedPlanId)changePage('Program');
            else{changePage('Plan');setLibraryOpen(true);setLibraryQuery(item.name);setLibraryExactId(id);}
        }
    };
    const programSections=[
        ...(v?.mode.coaching?[['coach','Continuous coaching','Future blocks and coaching permissions',Activity]]:[]),
        ...(v?[['cycle','Program and cycle','Training blocks and volume',Layers],
            ['week','Edit a training week','Exercises, sets, reps and rest',Pencil],
            ['management','Program management','Rename, Optimize, Refresh, copy',Settings2],
            ...(screen.hasArchivedLoadReference?[['archive','Original archived plan','Restart from an older plan',HistoryIcon]]:[]),
            ...(finalRecovery?[['deload','Final deload','Remove an upcoming deload',Clock]]:[]),
            ...(allInteriorRecoveryBlocks.length?[['interior-deload','Interior deload','Remove a mid-program deload',Clock]]:[]),
            ...(hasPercentagePlan(v.plan)?[['percentage-basis','Percentage load basis','Starting weights and available equipment',Target]]:[]),
            ...(v.plan.peakEvent||v.peakEventChoices?.length>0?[['peak-event','Peak event and taper','Event date, lifts and rest window',Target]]:[]),
            ['schedule','Training schedule','Availability and calendar',Clock]]:[]),
        ['create',hasBuilderDraft?'Resume plan draft':'Create training plan','New program or cycle',Target]
    ];
    const coachHasVolume=!!(v?.plan.continuous&&!active&&(v.plan.weeks.every(w=>w.status==='completed')&&v.plan.continuous.permissions.volume||[...(v.plan.archivedBlocks??[]).flatMap(b=>b.weeks),...v.plan.weeks].some(w=>w.volumeExperiment)));
    const coachSections=v?.mode.canConfigure?[
        ['preferences','Saved training preferences','Your current choices',Layers],
        ['limits','Future training preferences','Session limits, equipment and exclusions',Clock],
        ['programming','Future programming','Split, frequency and muscle priorities',Dumbbell],
        ['phase','Phase strategy','Future training phases and required lifts',Target],
        ['permissions','Coaching permissions','Control what Coach can propose',Settings2],
        ...(coachHasVolume?[['volume','Volume experiment','Review changes to training volume',Activity]]:[])
    ]:[];
    const jumpManagementSection=(scope,key)=>{
        const root=trainingRoot.current,anchor=key==='directory'?root?.querySelector('[data-'+scope+'-section-directory]'):root?.querySelector('[data-'+scope+'-section="'+key+'"]');
        if(!anchor||busy||visibleSettings)return;
        const chrome=root.querySelector('.wpb-rewrite-chrome');
        root.scrollTop=Math.max(0,root.scrollTop+anchor.getBoundingClientRect().top-root.getBoundingClientRect().top-
            (chrome?.getBoundingClientRect().height??0)-12);
        anchor.focus({preventScroll:true});
    };
    const jumpProgramSection=key=>jumpManagementSection('program',key);
    const jumpCoachSection=key=>jumpManagementSection('coach',key);
    const fromProgramShare=page==='Data'&&settingsFocus==='program-share';
    const parentPage=settingsPanel||fromSettingsDirectory?'Settings':fromProgramShare?'Program':{Program:'Plan',Coach:'Program',History:'Progress',Strength:'Progress',Settings:'Profile',Gyms:'Profile',Recovery:'Profile',Data:'Profile',Workout:'Home',Alternatives:'Plan',Notes:active?'Workout':'History','Workout equipment':'Workout'}[page];
    if(screen?.status==='training_screen_effort_recovery_required')return h(OriginalAppFrame,{theme:frameTheme,palette:THEMES[frameTheme].palette,adaptive:true,rootProps:{className:'wpb-rewrite-shell','data-rewrite-app-shell':true},frameClassName:'wpb-rewrite-tab-shell'},
        h('main',{className:'wpb-rewrite-training','aria-busy':busy,'data-active-effort-recovery':true},
            h(UiRootHeader,{title:'Resume saved workout'}),
            h(UiCard,{className:'wpb-rewrite-card'},h('h2',null,'Your workout needs a small compatibility update'),
                h('p',null,'Your completed sets, weights, reps, effort reports and rest timer have been checked. Confirm to keep them and continue your workout.'),
                h('p',null,'This will not change your program or delete any workout history.'),
                message&&h('p',{role:'status'},message),
                action('Confirm and resume',()=>run(()=>session.acceptEffortRecovery({review:screen.effortRecovery,accepted:true}),result=>{if(result.status==='training_ready')setPage('Workout');}),busy,'primary',{'data-confirm-effort-recovery':true}),
                action('Check again',()=>run(()=>session.read(),null,true),busy,'text'))));
    return h(OriginalAppFrame,{theme:frameTheme,palette:THEMES[frameTheme].palette,adaptive:true,rootProps:{className:'wpb-rewrite-shell','data-rewrite-app-shell':true},frameClassName:'wpb-rewrite-tab-shell'+(page==='Workout'&&active?' wpb-m3-workout-shell':'')},
        h('main',{ref:trainingRoot,onPointerDownCapture:page==='Workout'?dismissWorkoutNumericSelection:undefined,className:'wpb-rewrite-training'+(page==='Home'?' wpb-home':page==='Plan'?' wpb-plan':page==='Workout'?' wpb-workout':PROGRESS_PAGES[page]?' wpb-progress':''),'aria-busy':busy,'data-rewrite-page':page,'data-program-focused-review':focusedProgramReview||undefined,'data-freestyle-focused-review':focusedFreestyleReview||undefined,'data-scheduled-focused-review':focusedScheduledReview||undefined,'data-scheduled-focused-preparation':focusedScheduledPreparation||undefined,'data-plan-creation':creatingPlan||undefined,'data-focus-mode':page==='Workout'?'false':undefined},
        h('div',{className:'wpb-rewrite-chrome'},
            page==='Workout'&&active?h('header',{className:'wpb-m3-workout-topbar','data-workout-header':true},
                h('h1',{className:'wpb-m3-visually-hidden'},'Workout'),
                h(UiAction,{variant:'icon',className:'wpb-root-back','data-icon-only':true,'data-workout-header-control':'leave','aria-label':'Leave workout',title:'Leave workout — saved session stays active',disabled:busy,onClick:()=>changePage('Home')},
                    h(X,{size:23,'aria-hidden':true})),
                h('button',{type:'button',className:'wpb-m3-session-age','data-workout-session-age':sessionAge??'unavailable',
                    'data-workout-duration-state':sessionAge===null?'unavailable':durationPaused?'paused':'running',
                    'data-workout-duration-incomplete':durationIncomplete?'true':'false',
                    disabled:busy||sessionAge===null,
                    title:sessionAge===null?'Clock review required':durationIncomplete?'Measured session duration; unknown clock gap excluded':'Measured session duration, including rest while running',
                    'aria-label':sessionAge===null?'Session time unavailable; clock review required':(durationPaused?'Resume':'Pause')+' workout duration, '+ageDigits+(durationIncomplete?', unknown clock gap excluded':''),
                    'aria-pressed':durationPaused,onClick:()=>event(durationPaused?'resume_workout_duration':'pause_workout_duration')},
                    h(OriginalWorkoutTimerFace,{value:ageDigits}),durationPaused&&h('span',{className:'wpb-m3-duration-symbol','aria-hidden':true},'Ⅱ'),durationIncomplete&&h('span',{className:'wpb-m3-duration-symbol','aria-hidden':true},'*')),
                h('div',{className:'wpb-m3-workout-header-spacer','aria-hidden':true}),
                h(UiAction,{variant:'icon','data-icon-only':true,'data-workout-header-control':'focus',disabled:busy||emptyFreestyle,
                    'aria-label':focusMode?'Exit focus mode':'Focus mode','aria-pressed':focusMode,onClick:toggleWorkoutFocus,title:focusMode?'Exit focus mode':'Focus mode'},
                    h(focusMode?Minimize2:Maximize2,{size:19,'aria-hidden':true}),
                    h('span',{className:'wpb-m3-visually-hidden'},focusMode?'Exit focus mode':'Focus mode')),
                h('details',{className:'wpb-m3-workout-menu'},
                    h('summary',{'aria-label':'Workout options','data-workout-header-control':'options',title:'Workout options'},h(MoreHorizontal,{size:22,'aria-hidden':true})),
                    h('div',{className:'wpb-m3-workout-menu-panel'},
                        h('strong',null,'Workout options'),
                        h('details',{'data-workout-duration-options':true},h('summary',null,'Workout duration'),
                            h('p',null,'The timer counts session time including rest while running. Reset clears the displayed duration only; sets, rest countdown and session history are unchanged.'+(durationIncomplete?' An unmeasured clock gap was excluded.':'')),
                            action('Reset workout duration',()=>event('reset_workout_duration'),busy||sessionAge===null,'text',{'data-workout-duration-reset':true})),
                        action(keepAwake?'Turn screen lock prevention off':'Keep screen on',toggleKeepAwake,busy||!wakeSupported,'text',{'aria-pressed':wakeSupported&&keepAwake,'data-workout-keep-awake':true}),
                        action('Workout notes',()=>openWorkoutNotes(active.workoutId),busy||emptyFreestyle,'text'),
                        action('Review injuries and recovery',()=>changePage('Recovery'),busy,'text'),
                        h('details',{'data-workout-rest-preferences':true},h('summary',null,'Rest alerts'),
                            typeof globalThis.navigator?.vibrate==='function'&&action(restVibration?'Disable rest vibration':'Enable rest vibration',
                                ()=>changeRestVibration(!restVibration),busy,'tonal',{'aria-pressed':restVibration,'data-workout-rest-vibration':true}),
                            h('p',null,'Rest alerts are checked while the app runs and when you return. A suspended or closed browser cannot guarantee a background alert.')))),
                h(UiAction,{variant:'primary','data-icon-only':true,'data-workout-header-control':'finish',className:'wpb-m3-finish',onClick:()=>event('finish'),
                    disabled:!canFinishWorkout,'aria-label':'Finish workout',title:'Finish workout'},
                    h(CheckCircle2,{size:22,'aria-hidden':true}),h('span',{className:'wpb-m3-visually-hidden'},'Finish workout'))):
            h(UiRootHeader,{title:focusedProgramReview?'Review changes':focusedGymReview?'Review gym':focusedScheduledReview?'Review workout':focusedScheduledPreparation?'Prepare workout':creatingPlan?'New plan':settingsPanel?SETTINGS_TITLES[settingsPanel]:PAGE_TITLE[page]??page,
                actions:!focusedProgramReview&&(page==='Profile'||managingProgram||page==='Coach'&&coachSections.length>0||searchAvailable)?[
                    managingProgram&&v&&h(UiAction,{key:'program-sections',variant:'icon','data-icon-only':true,'data-program-directory-shortcut':true,'aria-label':'Program sections',title:'Program sections',disabled:busy||!!visibleSettings,onClick:()=>jumpProgramSection('directory')},h(Layers,{size:22,'aria-hidden':true})),
                    page==='Coach'&&coachSections.length>0&&h(UiAction,{key:'coach-sections',variant:'icon','data-icon-only':true,'data-coach-directory-shortcut':true,'aria-label':'Coach sections',title:'Coach sections',disabled:busy||!!visibleSettings,onClick:()=>jumpCoachSection('directory')},h(Layers,{size:22,'aria-hidden':true})),
                    page==='Profile'&&h(UiAction,{key:'settings',variant:'icon','data-icon-only':true,'data-profile-settings-shortcut':true,'aria-label':'Settings',title:'Settings',disabled:busy,onClick:()=>changePage('Settings')},h(Settings2,{size:22,'aria-hidden':true})),
                    searchAvailable&&h(UiAction,{key:'search',variant:'icon','data-icon-only':true,className:'wpb-root-search','aria-label':'Search',title:'Search',onClick:openGlobalSearch},h(Search,{size:20,'aria-hidden':true}))
                ].filter(Boolean):null,
                onBack:focusedProgramReview?()=>{if(!busy)cancelPlanReview();}:focusedGymReview?()=>{if(!busy)setGymChange(null);}:focusedScheduledReview?()=>{if(!busy)cancelScheduledReview();}:focusedScheduledPreparation?()=>{if(!busy)cancelScheduledPreparation();}:creatingPlan?()=>{if(!busy)showBuilder(false);}:parentPage&&!PROGRESS_PAGES[page]?()=>{
                    if(busy)return;
                    if(parentPage==='Settings')settingsReturnFocus.current=settingsPanel??{Gyms:'gyms',Recovery:'injuries',Data:'data'}[page]??null;
                    changePage(parentPage,null,null,parentPage==='Settings');
                }:null}),
            PROGRESS_PAGES[page]&&h(OriginalProgressTabs,{tab:PROGRESS_PAGES[page],disabled:busy,destinations:PROGRESS_DESTINATIONS,
                setTab:k=>changePage(PROGRESS_DESTINATIONS[k])})),
        // Classic screens are a device choice made in the new design's Settings.
        // The way back stays on every classic screen, never only in a sub-page.
        !uiNextEnabled()&&!(page==='Workout'&&active)&&h(UiCard,{className:'wpb-rewrite-card','data-ui-next-return':true},
            h('p',null,'You’re on the classic screens. Some features are only in the new design.'),
            action('Use the new design',()=>setUiNextEnabled(true),false,'primary')),
        updateWorker&&!(page==='Workout'&&active)&&h(UiCard,{className:'wpb-rewrite-card','data-rewrite-app-update':true},
            h('p',{role:'status'},active?'App update ready. Finish your workout before restarting.':'App update ready. Restart to install it.'),
            action(updateApplying?'Restarting…':'Restart to update',applyAppUpdate,!screen||!!active||!!screen?.selectionLocked||busy||updateApplying,'primary')),
        page==='Home'&&!focusedHomeReview&&h('div',{className:'wpb-home-context'},h('p',{className:'wpb-home-brand'},
            h('span',{className:'wpb-home-date','data-home-calendar-date':calendarDay===null?undefined:v.calendar.today},todayHeading))),
        v&&!freestyleActive&&!focusedHomeReview&&page==='Home'&&h(RewriteTodayHero,{view:v,name,busy,onReview:()=>reviewEquipment(),onResume:()=>changePage('Workout'),onPlan:()=>changePage('Plan'),onCoach:()=>changePage('Coach'),weekStrip:h(RewriteHomeWeek,{view:v,onOpenPlan:()=>changePage('Plan')})},
            next&&h(PlannedPairActions,{session:next.session,plan:v.plan,weekId:next.weekId,busy:busy||!!visibleSettings,editable:!active&&!(v.plan.continuous&&v.plan.customCatalogSnapshots&&v.plan.weeks.find(w=>w.id===next.weekId)?.phase==='recovery')&&v.plan.weeks.find(w=>w.id===next.weekId)?.status==='planned',onReview:reviewSettings})),
        page==='Home'&&freestyleActive&&h(UiCard,{className:'wpb-hero wpb-home-hero','data-freestyle-resume':true},
            h('h2',null,'Freestyle workout'),h('p',null,completedWorking+' working sets logged · no scheduled session'),
            action('Resume workout',()=>changePage('Workout'),busy,'primary')),
        page==='Home'&&screen&&!active&&h('div',{'data-freestyle-entry':true,hidden:focusedScheduledReview||focusedScheduledPreparation},
            freestyleDashboard&&freestyleDashboard.workspaceRevision===screen.workspaceRevision?h(FreestylePanel,{dashboard:freestyleDashboard,review:freestyleReview,routineReview:freestyleRoutineReview,busy,
                onReview:choices=>run(()=>session.reviewFreestyleStart({workspaceRevision:screen.workspaceRevision,...choices}),r=>setFreestyleReview(r.status==='freestyle_issuance_review'?r:null)),
                onStart:()=>run(()=>session.acceptFreestyleStart({review:freestyleReview,accepted:true}),r=>{if(r.status==='training_ready'){setFreestyleDashboard(null);setFreestyleReview(null);setWorkoutCompletion(null);setPage('Workout');}else if(r.reason!=='PERSISTENCE_RESULT_UNKNOWN')setFreestyleReview(null);}),
                onCancel:()=>run(()=>session.cancelFreestyleStart(),()=>setFreestyleReview(null)),
                onRoutineReview:choices=>run(()=>session.reviewFreestyleRoutineChange({workspaceRevision:screen.workspaceRevision,...choices}),r=>setFreestyleRoutineReview(r.status==='freestyle_routine_change_review'?r:null)),
                onRoutineAccept:()=>run(()=>session.acceptFreestyleRoutineChange({review:freestyleRoutineReview,accepted:true}),r=>{if(r.status==='training_ready'){setFreestyleDashboard(r.dashboard);setFreestyleRoutineReview(null);}else if(r.reason!=='PERSISTENCE_RESULT_UNKNOWN')setFreestyleRoutineReview(null);}),
                onRoutineCancel:()=>run(()=>session.cancelFreestyleRoutineChange(),()=>setFreestyleRoutineReview(null)),
                onClose:()=>{session.invalidateFreestyleReviews();setFreestyleDashboard(null);setFreestyleReview(null);setFreestyleRoutineReview(null);},onInvalidate:session.invalidateFreestyleReviews,onGyms:()=>changePage('Gyms')}):
            action('Freestyle and saved routines',()=>run(()=>session.readFreestyleDashboard({workspaceRevision:screen.workspaceRevision}),r=>{setFreestyleReview(null);setFreestyleRoutineReview(null);setFreestyleDashboard(r.status==='freestyle_routines_ready'?r:null);}),busy||screen.selectionLocked,'text',{'data-freestyle-open':true})),
        (page!=='Plan'||!originalPlan)&&h(DestinationRows,{page,onNavigate:changePage,busy}),
        page==='Profile'&&profile&&screen&&profile.workspaceRevision===screen.workspaceRevision&&h(RewriteProfileOverview,{
            key:profile.workspaceRevision,dashboard:profile,strength:strength?.workspaceRevision===screen?.workspaceRevision?strength:null,
            palette:THEMES[frameTheme].palette,busy,onStrength:()=>changePage('Strength'),onReload:()=>loadStrength(),
            onEdit:()=>{const root=trainingRoot.current,form=root?.querySelector('[data-profile-settings]');
                if(!form)return;const first=form.querySelector('select,input,button');form.scrollIntoView({block:'center'});first?.focus({preventScroll:true});}
        }),
        page==='Profile'&&h(YouSettingsHub,{
            onGyms:()=>changePage('Gyms'),onInjuries:()=>changePage('Recovery'),
            onOpenSettings:key=>key==='data'?changePage('Data'):changePage('Settings',key),
            rowOptions:{
                gyms:{disabled:busy,supporting:'Manage saved gyms and equipment','data-rewrite-destination':'Gyms'},
                prefs:{disabled:busy,supporting:'Saved programming choices and review controls','data-original-settings-key':'preferences'},
                workout:{disabled:busy,supporting:'Rest alerts and saved workout options','data-original-settings-key':'workout'},
                injuries:{disabled:busy,supporting:'Log and track recovery','data-rewrite-destination':'Recovery'},
                reminders:{disabled:busy,supporting:'Export dated workouts to your calendar','data-original-settings-key':'reminders'},
                appearance:{disabled:busy,'data-original-settings-key':'appearance'},
                engine:{disabled:busy,supporting:'Rewritten engine active','data-original-settings-key':'engine'},
                data:{disabled:busy,supporting:'Export or restore a training backup','data-rewrite-destination':'Data'},
                about:{disabled:busy,supporting:'Workspace and engine information','data-original-settings-key':'about'},
                all:{disabled:busy,'data-rewrite-destination':'Settings'}
            }
        }),
        settingsPanel==='exercises'&&screen&&h(CustomExerciseDefinitions,{
            dedicated:true,
            definitions:profile?.workspaceRevision===screen.workspaceRevision?profile.profile.customExercises:null,
            review:profileChange?.proposal.request.expectedWorkspaceRevision===screen.workspaceRevision&&profileChange.proposal.request.event.type==='custom_exercise'?profileChange:null,
            busy,locked:!!screen.selectionLocked||!!(profileChange&&profileChange.proposal.request.event.type!=='custom_exercise'),onLoad:()=>loadProfile('lb',false),onReview:(value,previous)=>reviewProfileChange('custom_exercise',value,previous),onAccept:acceptProfileChange,onCancel:()=>setProfileChange(null)}),
        page==='Exercises'&&h(RewriteExerciseLibrary,{palette:THEMES[frameTheme].palette,plan:v?.plan,personalDefinitions:screen?.personalExerciseLibrary,busy,requestedDetail:exerciseSearchTarget,
            customDefinitionsPanel:screen&&h(CustomExerciseDefinitions,{
                definitions:profile?.workspaceRevision===screen.workspaceRevision?profile.profile.customExercises:null,
                review:profileChange?.proposal.request.expectedWorkspaceRevision===screen.workspaceRevision&&profileChange.proposal.request.event.type==='custom_exercise'?profileChange:null,
                busy,locked:!!screen.selectionLocked||!!(profileChange&&profileChange.proposal.request.event.type!=='custom_exercise'),onLoad:()=>loadProfile('lb',false),onReview:(value,previous)=>reviewProfileChange('custom_exercise',value,previous),onAccept:acceptProfileChange,onCancel:()=>setProfileChange(null)}),
            performance:dashboard?.workspaceRevision===screen?.workspaceRevision?dashboard:null,registeredSetups:screen?.registeredExerciseSetups??[],
            goalLocked:!!screen?.selectionLocked,
            favorites:screen?.exerciseFavorites,profileReviewBusy:!!profileChange,
            setups:screen?.exerciseSetups,setupReview:profileChange&&screen&&profileChange.proposal.request.expectedWorkspaceRevision===screen.workspaceRevision&&profileChange.proposal.request.event.type==='exercise_setup'?profileChange:null,
            onReviewSetup:screen?(value,previous)=>reviewProfileChange('exercise_setup',value,previous):null,onAcceptSetup:acceptProfileChange,onCancelSetup:()=>setProfileChange(null),
            noteDashboard:exerciseNotes?.workspaceRevision===screen?.workspaceRevision?exerciseNotes:null,onLoadNotes:loadExerciseNotes,onSaveNote:saveExerciseNote,
            favoriteReview:profileChange&&screen&&profileChange.proposal.request.expectedWorkspaceRevision===screen.workspaceRevision&&profileChange.proposal.request.event.type==='exercise_favorite'?profileChange:null,
            onReviewFavorite:screen?(value,previous)=>reviewProfileChange('exercise_favorite',value,previous):null,
            onAcceptFavorite:acceptProfileChange,onCancelFavorite:()=>setProfileChange(null),
            goalReview:profileChange&&screen&&profileChange.proposal.request.expectedWorkspaceRevision===screen.workspaceRevision&&profileChange.proposal.request.event.type==='exercise_goal'?profileChange:null,
            onReviewGoal:screen?(value,previous)=>reviewProfileChange('exercise_goal',value,previous):null,
            onAcceptGoal:acceptExerciseGoal,onCancelGoal:()=>setProfileChange(null),
            onReadPerformance:screen?scope=>{setProfileChange(null);void loadDashboard(scope);}:null,onCalc:screen?tab=>{if(!busy)void openCalculator(tab);}:null}),
        message&&!startLoadIssue&&h('p',{role:'status'},message),
        draftStorageIssue&&(page==='Program'||page==='Home'&&screen?.library?.length===0)&&h('p',{role:'status'},draftStorageIssue),
        workoutCompletion&&page==='Home'&&!active&&!focusedHomeReview&&h(WorkoutCompletionSummary,{performance:workoutCompletion.performance,workoutId:workoutCompletion.workoutId,busy,
            reports:workoutCompletion.reports,onFeedback:slotId=>openWorkoutNotes(workoutCompletion.workoutId,null,slotId),
            onHistory:scope=>{
                if(busy||!screen||!workoutCompletion.workoutId)return;
                if(!scope){changePage('History',null,workoutCompletion.workoutId);return;}
                const group=workoutCompletion.performance?.prNotifications?.notifications?.find(g=>g.scope===scope&&g.workoutId===workoutCompletion.workoutId);
                if(group)changePage('History',null,workoutCompletion.workoutId,false,null,{exerciseId:JSON.parse(group.scope)[0],equipmentScope:group.scope});
            },onDismiss:()=>setWorkoutCompletion(null)}),
        dueRestAlert&&h(UiCard,{className:'wpb-rewrite-card','data-rest-alert':true},
            h('p',{role:'status'},'Rest complete · '+(active.rows.find(r=>r.id===dueRestAlert.nextRowId)?.identity.exerciseId?
                'Next: '+label(active.rows.find(r=>r.id===dueRestAlert.nextRowId).identity.exerciseId):'Ready for your next set')),
            action('Acknowledge rest alert',acknowledgeRest,busy,'primary')),
        !screen?h('p',{role:'status'},'Opening training workspace…'):null,
        screen&&screen.library?.length>0&&!creatingPlan&&!focusedHomeReview&&['Home','Plan','Program'].includes(page)&&
            (page!=='Plan'||!originalPlan||libraryExpanded)&&section(libraryExpanded?'Training library':'Current program',
            h('div',{className:'wpb-rewrite-library','data-training-library':true},
                selectedPlan&&h('div',{className:'wpb-rewrite-current-plan'},
                    h('div',{'data-active-program-id':selectedPlan.id},h('strong',{'data-active-program-name':true},selectedPlan.name),
                        h('p',null,(selectedPlan.split?label(selectedPlan.split)+' · ':'')+selectedPlan.weeks+' weeks')),
                    screen.library.length>1&&action(libraryOpen?'Close programs':'Switch program',()=>{setLibraryOpen(!libraryOpen);setLibraryPreview(null);setLibraryQuery('');setLibraryExactId(null);setLibraryMode('all');setLibraryStatus('all');},
                        busy||screen.selectionLocked,'tonal',{'aria-expanded':libraryOpen})),
                libraryExpanded&&h('div',{'data-program-chooser':true,className:'wpb-rewrite-program-chooser'},
                    screen.library.length>1&&h('div',{className:'wpb-rewrite-program-discovery'},
                        h('label',null,'Find a program',h(UiField,{type:'search',value:libraryQuery,disabled:busy,
                            placeholder:'Name, split or duration',onChange:e=>{setLibraryExactId(null);setLibraryQuery(e.target.value);}})),
                        libraryQuery&&action('Clear search',()=>{setLibraryQuery('');setLibraryExactId(null);},busy,'text'),
                        libraryExactId&&h('p',{'data-library-exact-search':libraryExactId,className:'wpb-rewrite-support'},'Exact search result. Select this program to switch, or clear search to see the full library.'),
                        h('label',null,'Training mode',h(UiField,{as:'select',value:libraryMode,disabled:busy,onChange:e=>setLibraryMode(e.target.value),'data-library-mode-filter':true},
                            h('option',{value:'all'},'All modes'),h('option',{value:'fixed_program'},'Fixed programs'),h('option',{value:'fixed_cycle'},'Training cycles'),h('option',{value:'continuous'},'Continuous training'),h('option',{value:'unresolved'},'Requires mode review'))),
                        h('label',null,'Training status',h(UiField,{as:'select',value:libraryStatus,disabled:busy,onChange:e=>setLibraryStatus(e.target.value),'data-library-status-filter':true},
                            h('option',{value:'all'},'All statuses'),h('option',{value:'remaining'},'Training remaining'),h('option',{value:'completed'},'Current block completed'))),
                        h('label',null,'Program order',h(UiField,{as:'select',value:libraryOrder,disabled:busy,onChange:e=>setLibraryOrder(e.target.value),'data-library-order':true},
                            h('option',{value:'saved'},'Saved order'),h('option',{value:'current'},'Current program first'),h('option',{value:'name'},'Program name'),h('option',{value:'remaining'},'Most remaining weeks'))),
                        (libraryMode!=='all'||libraryStatus!=='all'||libraryOrder!=='saved')&&action('Clear program filters',()=>{setLibraryMode('all');setLibraryStatus('all');setLibraryOrder('saved');},busy,'text'),
                        h('p',{role:'status',className:'wpb-rewrite-support'},listedPlans.length+' of '+screen.library.length+' programs')),
                    listedPlans.map(p=>h('div',{key:p.id,className:'wpb-rewrite-program-result','data-library-plan':p.id},h(UiChoice,{selected:p.id===screen.selectedPlanId,disabled:busy||screen.selectionLocked,
                        className:'wpb-rewrite-program-option',onClick:()=>select(p.id)},p.name),
                        h('p',{className:'wpb-rewrite-support','data-library-plan-progress':true},libraryModeName(p)+' · '+p.completedWeeks+' of '+p.weeks+' current weeks complete · '+libraryStatusName(p)),
                        action('Preview program',()=>inspectLibraryPlan(p.id),busy||screen.selectionLocked,'text',{'data-preview-library-plan':p.id,'aria-label':'Preview program '+p.name}),
                        libraryPreview?.planId===p.id&&libraryPreview.workspaceRevision===screen.workspaceRevision&&!screen.selectionLocked&&
                            h(LibraryPlanPreview,{key:p.id+':'+p.revision,preview:libraryPreview,busy,onClose:()=>setLibraryPreview(null)}))),
                    !listedPlans.length&&h('p',null,'No matching programs.')))),
        screen&&page==='Home'&&!active&&!focusedHomeReview&&screen.library?.length===0&&section('Start training',h('div',null,
            h('p',null,'Create your first training plan, configure your gym, or restore a compatible backup.'),
            action(hasBuilderDraft?'Resume plan draft':'Create your first plan',()=>{changePage('Program');showBuilder(true);},busy,'primary'),
            action('Browse program gallery',()=>{changePage('Program');showBuilder(false);setGalleryOpen(true);},busy,'tonal',{'data-home-gallery-open':true}),
            action('Set up gym',()=>changePage('Gyms'),busy),
            action('Backup and restore',()=>changePage('Data'),busy))),
        v&&!freestyleActive&&!focusedHomeReview&&page==='Home'&&h(GamePlan,{view:v}),
        originalPlan&&week&&h(OriginalPlanView,{key:v.plan.id,...originalPlan,projection:{...originalPlan.projection,
            volume:(_p,n,open,onToggle)=>h(OriginalPlanVolumeCard,{model:selectedVolume,week:n,open,onToggle,label})},embedded:true,parentScroll:trainingRoot,busy,taskFirstSessionSummary:true,
            selectedWeek:week.absoluteWeek,onPickWeek:n=>setPlanWeek(v.plan.weeks.find(w=>w.absoluteWeek===n)?.id??null),
            onSwitchProgram:screen.library.length>1&&!active?()=>{setLibraryOpen(true);setLibraryQuery('');setLibraryExactId(null);setLibraryMode('all');setLibraryStatus('all');trainingRoot.current?.scrollTo({top:0});}:null,
            onOpenProgram:()=>changePage('Program'),
            onOpenDay:(id,n)=>{const chosen=v.plan.weeks.find(w=>w.absoluteWeek===n);if(next?.weekId===chosen?.id&&next.session.dayId===id&&!active&&v.canStart){changePage('Home');void reviewEquipment();}else setPlanSessionDetail(x=>x===id?null:id);},
            blockNavigation:blocks.length>1&&h('div',{'aria-label':'Training blocks','data-plan-block-switcher':true,className:'wpb-rewrite-block-choices'},
                blocks.map((b,i)=>h(UiChoice,{key:b.id,selected:b.id===week.blockId,disabled:busy,onClick:()=>setPlanWeek(b.weeks.find(w=>w.id===next?.weekId)?.id??b.weeks[0].id),'aria-label':phaseTitle(b.phase)+' block '+(i+1)},phaseTitle(b.phase)))),
            renderSessionActions:(w,d)=>h('div',null,
                planSessionDetail===d.dayId&&h('div',{className:'wpb-plan-session-trains','data-rewrite-session-detail':d.dayId},
                    h('p',null,d.done?'Completed session':d.skipped?'Skipped session':d.entry?.date?'Scheduled '+d.entry.date:'Flexible scheduling'),
                    h('ul',{className:'wpb-plan-session-exercises'},d.session.exercises.map(x=>h('li',{key:x.slotId},planExerciseName(v.plan,x.exerciseId)+' · '+x.sets+' × '+(x.prescription?.reps?.join('–')??'Reviewed'))))),
                h(PlannedPairActions,{session:d.session,plan:v.plan,weekId:w.id,busy:busy||!!visibleSettings,editable:!active&&!(v.plan.continuous&&v.plan.customCatalogSnapshots&&w.source.phase==='recovery')&&w.source.status==='planned',onReview:reviewSettings}),
                w.source.status==='planned'&&d.session.exercises.filter(x=>['hypertrophy_isolation','hypertrophy_compound'].includes(x.prescription?.role)).map(x=>h('div',{key:x.slotId,'data-plan-slot':x.slotId},
                    action('Find alternatives',()=>loadAlternatives(w.id,d.dayId,x.slotId),busy||!!active,'text',{'aria-label':'Find alternatives for '+planExerciseName(v.plan,x.exerciseId)}))))}),
        v&&page==='Coach'&&v.plan.continuous&&!active&&v.plan.weeks.every(w=>w.status==='completed')&&
            section('Next training block',h('div',{'data-coach-next-block-actions':true},
                h('p',null,'Review your actual completed training before continuing. Recovery and phase changes require approval.'),
                v.plan.futureBlockIntent&&h('div',{'data-coach-boundary-draft':true},
                    h('h3',null,'Saved future preferences'),
                    h('dl',{className:'wpb-rewrite-review-metrics'},Object.entries(v.plan.futureBlockIntent.proposed).map(([k,value])=>h('div',{key:k},h('dt',null,futureFieldLabel[k]),h('dd',null,futureValueText(v.plan.futureBlockIntent.before[k],k)+' → '+futureValueText(value,k))))),
                    action('Review future training limits',reviewFutureBoundary,busy||!!visibleSettings,'primary'),
                    h('p',{className:'wpb-rewrite-support'},'You can also review the next block using the current preferences. That review does not apply the saved draft. Recovery and phase decisions may need to happen first.')),
                v.plan.legacyContinuousRehearsal&&v.plan.continuous.preset==='auto_coach'&&!v.plan.legacyQueuedRenewal?
                    h(QueuedTopologyReview,{key:v.plan.id+':'+v.plan.revision,busy,onReview:reviewNextBlock}):
                    action('Review next training block',()=>reviewNextBlock(),busy||!!visibleSettings,v.plan.futureBlockIntent?'tonal':'primary'))),
        page==='Coach'&&v?.mode.coaching&&h(CoachWorkspaceOverview,{view:v,comparison:compared,busy,onCompare:reviewComparison,
            onPlan:()=>changePage('Plan'),onProgram:()=>changePage('Program'),onWorkout:()=>changePage('Workout')}),
        page==='Coach'&&v?.mode.coaching&&v.plan.customCatalogSnapshots?.length>0&&section('Personal exercise coaching',h('div',{'data-personal-coach-scope':true},
            h('p',null,'Keep your personal exercises and equipment settings. Review the next block after logging enough workouts.'),
            h('p',{className:'wpb-rewrite-support'},'Reviewed recovery requires volume, phase and deload permission. Hypertrophy phase renewal requires separate phase permission, comparable completed workouts and reviewed block length. Cross-phase strength and peak personal programming require additional review.'))),
        page==='Coach'&&v&&!v.mode.coaching&&section('Continuous coaching',h('div',null,
            h('p',null,'This plan does not have an active continuous coaching configuration.'),action('Program management',()=>changePage('Program'),busy))),
        page==='Coach'&&coachSections.length>0&&h(UiCard,{as:'section',className:'wpb-you-settings-group','data-coach-section-directory':true,tabIndex:-1,'aria-label':'Coach sections'},
            h(UiSectionTitle,{className:'wpb-rewrite-program-directory-title'},'Manage coaching'),
            coachSections.map(([key,headline,supporting,Icon])=>h(UiListItem,{key,className:'wpb-you-settings-row',disabled:busy||!!visibleSettings,'data-coach-section-link':key,onClick:()=>jumpCoachSection(key),leading:h(Icon,{size:18,'aria-hidden':true}),headline,supporting,trailing:h(ChevronRight,{size:18,'aria-hidden':true})}))),
        v&&managingProgram&&section('Program and cycle',h('div',{className:'wpb-program-training-overview','data-program-training-overview':true},
            h('div',{className:'wpb-rewrite-setting-summary'},h('strong',null,v.mode.status==='mode_ready'?(v.mode.presetTitle??label(v.mode.mode)):label(v.mode.reason)),
                v.mode.customized&&h(UiTag,null,'Custom permissions')),
            h(CycleBlockList,{blocks,currentWeekId:active?.issuance?.weekId??next?.weekId,busy,
                onOpen:id=>{changePage('Plan');setPlanWeek(id);}}),
            (v.plan.archivedBlocks??[]).length>0&&h('details',{'data-archived-cycle-history':true},
                h('summary',null,'Completed block history ('+v.plan.archivedBlocks.length+')'),
                v.plan.archivedBlocks.map(b=>h(ArchivedBlockInspector,{key:b.blockId,block:b,plan:v.plan}))),
            h(ScopedBlockComparison,{key:v.plan.id+':'+v.plan.revision,plan:v.plan,blocks,currentBlockId:blocks.find(b=>b.weeks.some(w=>w.id===(active?.issuance?.weekId??next?.weekId)))?.id??blocks.at(-1)?.id,
                busy,comparison:compared,onCompare:reviewComparison,onClear:()=>setComparison(null)},
            compared&&h('div',{'data-block-comparison':true},
                h('p',null,'Planned working sets per week. Observed values include complete verified weeks only.'),
                h(MuscleVolumeComparison,{key:compared.planId+':'+compared.planRevision,comparison:compared}),
                compared.blocks.map(b=>h(UiCard,{key:b.blockId,className:'wpb-rewrite-card'},
                    h('h3',null,phaseTitle(b.phase)+' · Weeks '+compared.weeks.find(w=>w.blockId===b.blockId)?.absoluteWeek+'–'+compared.weeks.findLast(w=>w.blockId===b.blockId)?.absoluteWeek),
                    h('p',null,'Planned: '+b.plannedAverageWorkingSets+' working sets/week'),
                    h('p',null,b.observedAverageWorkingSets===null?'Observed: not enough completed data':
                        'Observed: '+b.observedAverageWorkingSets+' working sets/week'),
                    h('p',null,b.completedObservedWeeks+' of '+b.weekCount+' verified weeks'),
                    h('dl',null,Object.entries(b.plannedAverageMilliSets).filter(([id,n])=>id.startsWith('direct.')&&n>0)
                        .map(([id,n])=>h('div',{key:id},h('dt',null,label(id.slice(7))),h('dd',null,(n/1000).toLocaleString(undefined,{maximumFractionDigits:2})+' direct sets/week'))))))))),'cycle'),
        screen&&managingProgram&&v&&h(UiCard,{as:'section',className:'wpb-you-settings-group','data-program-section-directory':true,tabIndex:-1,'aria-label':'Program sections'},
            h(UiSectionTitle,{className:'wpb-rewrite-program-directory-title'},'Manage your program'),
            h('div',{className:'wpb-program-directory-grid'},programSections.map(([key,headline,supporting,Icon])=>h(UiListItem,{key,className:'wpb-you-settings-row',
                disabled:busy||!!visibleSettings,'data-program-section-link':key,onClick:()=>jumpProgramSection(key),
                leading:h(Icon,{size:18,'aria-hidden':true}),headline,supporting,
                trailing:h(ChevronRight,{size:18,'aria-hidden':true})})))),
        v&&managingProgram&&v.mode.coaching&&section(v.mode.presetTitle,h('div',null,
            h('p',null,'Review your training evidence, future block decisions and coaching permissions in one place.'),
            action('Open coaching workspace',()=>changePage('Coach'),busy,'primary',{'data-rewrite-destination':'Coach'})),'coach'),
        screen&&managingProgram&&section(v?'Create training plan':'Start your training plan',
            h('div',{className:'wpb-rewrite-program-create','data-program-create-options':v?'existing':'empty'},
                !v&&h('p',{className:'wpb-rewrite-support'},hasBuilderDraft?'Continue your saved draft, or explore the available starters.':'Build a plan around your schedule, equipment and goals, or customize a starter.'),
                action(hasBuilderDraft?'Resume plan draft':'Create plan',()=>showBuilder(true),busy||!!active,'primary'),
                action('Browse program gallery',()=>setGalleryOpen(true),busy||!!active||!!visibleSettings,'tonal',{'data-gallery-open':true,'aria-expanded':galleryOpen})),'create'),
        screen&&managingProgram&&galleryOpen&&!active&&h(ProgramGallery,{busy:busy||!!visibleSettings,protectedDraft:hasBuilderDraft,onSelect:useGalleryStarter,onClose:()=>setGalleryOpen(false)}),
        creatingPlan&&h('div',{className:'wpb-rewrite-creation'},
            !visibleSettings&&h(BuilderForm,{busy,onReview:reviewCreation,failedReview:builderFailure,today:v?.calendar?.today,personalOptions:screen.personalExerciseOptions??[],
                choices:builderDraft?.choices??DEFAULT_BUILDER_CHOICES,setChoices:update=>editBuilderDraft('choices',DEFAULT_BUILDER_CHOICES,update),
                lift:builderDraft?.lift??DEFAULT_BUILDER_LIFT,setLift:update=>editBuilderDraft('lift',DEFAULT_BUILDER_LIFT,update),
                step:builderDraft?.step??0,setStep:next=>editBuilderDraft('step',0,()=>next)}),
            hasBuilderDraft&&!visibleSettings&&h('details',{className:'wpb-rewrite-draft-discard'},
                h('summary',null,'Discard draft'),h('p',null,'Clear the choices for this unfinished plan?'),
                action('Discard plan draft',resetBuilderDraft,busy,'text'))),
        v&&managingProgram&&section('Edit a training week',h('div',{'data-program-pairing-scope':true},
            h('p',{className:'wpb-rewrite-support'},'Choose a week, then review only the exercise settings you want to change.'),
            h('label',null,'Week to manage',h(UiField,{as:'select',value:week?.id??'',disabled:busy||!!active||!!visibleSettings,
                'data-program-edit-week':true,onChange:e=>setPlanWeek(e.target.value)},
                blocks.map((b,i)=>h('optgroup',{key:b.id,label:phaseTitle(b.phase)+' · Block '+(i+1)},
                    b.weeks.map(w=>h('option',{key:w.id,value:w.id},'Week '+w.absoluteWeek+' · '+label(w.status))))))),
            week?.status==='planned'?h('div',{className:'wpb-rewrite-program-workspace','data-program-adaptive-workspace':true},
                h('div',{className:'wpb-rewrite-program-panes'},
                h('div',{className:'wpb-rewrite-program-day-context','data-program-day-context':true},
                    h('label',null,'Workout to edit',h(UiField,{as:'select',value:focusedProgramDay??'',disabled:busy||!!active||!!visibleSettings,'data-program-day-scope':true,
                        onChange:e=>{setProgramDayScope({key:programScopeKey,day:e.target.value||null});setProgramExerciseScope(null);}},
                        h('option',{value:''},'All workouts'),week.sessions.map(s=>h('option',{key:s.dayId,value:s.dayId},sessionName(s))))),
                    focusedProgramDay&&(()=>{const s=week.sessions.find(s=>s.dayId===focusedProgramDay);return h('div',{className:'wpb-rewrite-program-day-summary','data-program-day-summary':s.dayId},
                        h('strong',null,sessionName(s)),h('span',null,s.exercises.length+' exercises · '+s.exercises.reduce((sum,e)=>sum+e.sets,0)+' working sets'),
                        h('p',{className:'wpb-rewrite-support'},'Choose an exercise to focus its settings. Pairing stays at workout level.'),
                        h('label',null,'Exercise to edit',h(UiField,{as:'select',value:focusedProgramSlot??'',disabled:busy||!!active||!!visibleSettings,'data-program-exercise-scope':true,onChange:event=>setProgramExerciseScope({key:programExerciseScopeKey,slot:event.target.value||null})},h('option',{value:''},'All exercises'),s.exercises.map(e=>h('option',{key:e.slotId,value:e.slotId},planExerciseName(v.plan,e.exerciseId))))),
                        h('ol',null,s.exercises.map(e=>h('li',{key:e.slotId,'data-program-day-roster':e.slotId,hidden:!!focusedProgramSlot&&focusedProgramSlot!==e.slotId},h('span',null,planExerciseName(v.plan,e.exerciseId)),h('strong',null,e.sets+' sets')))));})()),
                h('div',{className:'wpb-rewrite-program-edit-pane','data-program-edit-pane':true},
                h('h3',{className:'wpb-rewrite-program-edit-heading'},focusedProgramSlot?'Exercise settings':focusedProgramDay?'Workout settings':'Week settings'),
                v.plan.customCatalogSnapshots&&(v.plan.continuous||v.plan.archivedBlocks?.length||v.plan.futureBlockIntent||!v.plan.constructionRecipe)?
                    h('p',{'data-personal-order-protected':true},'Exercise order editing is not available for this program. Your workouts stay unchanged.'):
                h('details',{'data-program-exercise-order':true},h(UiSummary,{variant:'disclosure'},'Edit exercise order'),
                    h('p',null,'Move isolation exercises earlier or later in an upcoming workout. Paired and specialized exercises stay in order. Sets and targets stay the same.'),
                    week.sessions.map(s=>h('div',{key:s.dayId,'data-program-editor-day':s.dayId,hidden:!!focusedProgramDay&&focusedProgramDay!==s.dayId},!focusedProgramSlot&&h('h3',null,sessionName(s)),s.exercises.map((x,i)=>{
                        const eligible=e=>v.plan.customCatalogSnapshots?personalExerciseOrderEditable(week,s,e,planCustomCatalog(v.plan,EXERCISES)):
                            e?.prescription?.role==='hypertrophy_isolation'&&!e.prescription.advancedTechnique&&!e.prescription.percentageProtocol&&!e.prescription.legacyPercentageReference&&!e.prescription.legacyAdvancedProgression;
                        return h('div',{key:x.slotId,'data-program-order-slot':x.slotId,'data-program-editor-slot':x.slotId,hidden:!!focusedProgramSlot&&focusedProgramSlot!==x.slotId},h('p',null,planExerciseName(v.plan,x.exerciseId)+' · '+x.sets+' sets'),
                            [-1,1].map(direction=>action(direction===-1?'Move earlier':'Move later',()=>reviewSettings({kind:'reorder_exercises',exerciseOrder:{weekId:week.id,dayId:s.dayId,slotId:x.slotId,direction}}),
                                busy||!!active||!!visibleSettings||!!s.executionGroups?.length||!eligible(x)||!eligible(s.exercises[i+direction]),'text',{'aria-label':(direction===-1?'Move earlier: ':'Move later: ')+planExerciseName(v.plan,x.exerciseId),'data-order-direction':direction})));
                    })))),
                h(ProgramPrescriptionEditor,{key:'prescription:'+week.id+':'+v.plan.revision,week,plan:v.plan,focusedDay:focusedProgramDay,focusedSlot:focusedProgramSlot,hasRecipe:!!v.plan.constructionRecipe,busy:busy||!!active||!!visibleSettings,onReview:reviewSettings}),
                h(ProgramRestEditor,{key:'rest:'+week.id+':'+v.plan.revision,week,plan:v.plan,focusedDay:focusedProgramDay,focusedSlot:focusedProgramSlot,busy:busy||!!active||!!visibleSettings,onReview:reviewSettings}),
                v.plan.continuous&&v.plan.customCatalogSnapshots&&week.phase==='recovery'?
                    h('p',{'data-personal-continuous-pairing-protected':true},'Recovery pairing follows the reviewed productive baseline. Finish recovery before editing future productive groups.'):
                    h(ExercisePairEditor,{key:'pair:'+week.id+':'+v.plan.revision,week,plan:v.plan,focusedDay:focusedProgramDay,busy:busy||!!active||!!visibleSettings,onReview:reviewSettings})))):
                h('p',{'data-program-week-protected':true},'This week has already started or finished. Choose a future week to edit exercises and pairings.')),'week'),
        v&&managingProgram&&section('Program management',h('div',null,
            h(ProgramNameEditor,{key:'name:'+v.plan.id+':'+v.plan.revision,plan:v.plan,busy:busy||!!active||!!visibleSettings,onReview:reviewSettings}),
            h(ImportedProgramSource,{plan:v.plan}),
            action('Share or import program',()=>changePage('Data','program-share'),busy||!!active||!!visibleSettings,'tonal',{'data-program-share-shortcut':true}),
            v.plan.constructionRecipe?
                h('div',null,
                    h('p',{className:'wpb-rewrite-support'},'Review changes to upcoming workouts without changing training you have already started or finished.'),
                    active&&h('p',null,'Finish or resolve your active workout before reviewing program changes.'),
                    h(ReconstructionScopeActions,{key:v.plan.id+':'+v.plan.revision,plan:v.plan,busy:busy||!!active||!!visibleSettings,onReview:reviewReconstruction}),
                    h('p',{className:'wpb-rewrite-support'},'Preview changes to upcoming weeks and training volume before approving. Nothing changes until you approve.'),
                    !v.plan.weeks.some(w=>w.status==='planned')&&h('p',{className:'wpb-rewrite-support'},'No upcoming weeks to update.'),
                    h('details',null,h(UiSummary,{variant:'disclosure'},'Start a separate copy'),
                        h('p',null,'Restart and Duplicate create a separate plan with flexible scheduling. Your source plan is retained.'),
                        h('div',{className:'wpb-rewrite-management-actions'},['restart','duplicate'].map(op=>
                            action(label(op),()=>reviewReconstruction(op),busy||!!active||!!visibleSettings,'tonal',{key:op}))))):
                screen.hasArchivedConstructionReference?
                    h(MigratedPlanReview,{key:v.plan.id+':'+v.plan.revision,plan:v.plan,busy:busy||!!active||!!visibleSettings||!v.plan.weeks.some(w=>w.status==='planned'),onReview:reviewReconstruction}):
                    h('p',null,'This plan needs an update before it can be rebuilt. Your current training stays unchanged.')),'management'),
        v&&managingProgram&&screen.hasArchivedLoadReference&&section('Original archived plan',
            h(ArchivedRestartReview,{key:v.plan.id+':'+v.plan.revision,busy:busy||!!active||!!visibleSettings,onReview:reviewReconstruction}),'archive'),
        v&&managingProgram&&finalRecovery&&section('Final deload',h('div',null,
            h('p',null,'Review removal of the final unissued recovery block. Completed training stays intact; dependent or protected work cannot be removed.'),
            action('Review final deload removal',()=>reviewSettings({kind:'remove_planned_deload',
                deload:{blockId:lastPlanWeek.blockId,reason:'Athlete chose to remove the final deload'}}),
                busy||!!active||!!visibleSettings,'tonal')),'deload'),
        v&&managingProgram&&allInteriorRecoveryBlocks.length>0&&section('Interior deload',h('div',null,
            h('p',null,'Review removing an unissued recovery block. Later weeks must reconstruct with identical prescriptions and valid predecessor audits. Strict dates and protected work are not changed.'),
            allInteriorRecoveryBlocks.map(b=>h('div',{key:b.id},
                h('p',null,'Week '+b.weeks[0].absoluteWeek+' · '+b.weeks.length+' recovery '+(b.weeks.length===1?'week':'weeks')),
                interiorRecoveryBlocks.includes(b)?action('Review deload removal · Week '+b.weeks[0].absoluteWeek,()=>reviewSettings({kind:'remove_planned_deload',
                    deload:{blockId:b.id,reason:'Athlete chose to remove an interior deload'}}),busy||!!active||!!visibleSettings,'tonal',{'data-interior-deload-block':b.id}):
                    h('p',{'data-interior-deload-unavailable':b.id,className:'wpb-rewrite-support'},
                        v.plan.calendar?.mode==='strict'?'Strict dates require a separate schedule review.':!v.plan.constructionRecipe?'A verified construction recipe is required.':
                        v.plan.weeks.slice(v.plan.weeks.findIndex(w=>w.blockId===b.id)).some(w=>w.status!=='planned')?'Issued or completed training is protected.':'This cycle requires a separate dependency review.')))),'interior-deload'),
        v&&managingProgram&&hasPercentagePlan(v.plan)&&section('Percentage load basis',h(InitialPercentageBasisPanel,{
            key:v.plan.id+':'+v.plan.revision+':'+screen.workspaceRevision,plan:v.plan,busy:busy||!!active||!!visibleSettings,
            onLoad:after=>run(()=>session.readInitialPercentageOptions({workspaceRevision:screen.workspaceRevision}),after),
            onReview:values=>{setSettingsReview(null);return run(()=>session.reviewInitialPercentageBasis({workspaceRevision:screen.workspaceRevision,...values}),result=>{
                if(result.status==='operation_review')setSettingsReview(result);
            });}}),'percentage-basis'),
        v&&managingProgram&&!v.plan.continuous&&v.plan.weeks.every(w=>w.status==='completed')&&v.plan.weeks.at(-1)?.sessions.some(s=>s.exercises.some(e=>e.prescription?.percentageProtocol?.scheme==='531'))&&section('Continue completed 5/3/1 wave',h(NativeWaveAppendPanel,{
            key:v.plan.id+':'+v.plan.revision+':'+screen.workspaceRevision,plan:v.plan,busy:busy||!!active||!!visibleSettings,
            onLoad:after=>run(()=>session.readNativeWaveOptions({workspaceRevision:screen.workspaceRevision}),after),
            onReview:(choices,after)=>{setSettingsReview(null);return run(()=>session.reviewNativeWaveAppend({workspaceRevision:screen.workspaceRevision,choices}),result=>{
                after(result);if(result.status==='operation_review')setSettingsReview(result);
            });}}),'native-wave'),
        v&&managingProgram&&(v.plan.peakEvent||v.peakEventChoices?.length>0)&&section('Peak event and taper',h(PeakEventEditor,{
            key:v.plan.id+':'+v.plan.revision+':'+screen.workspaceRevision+':'+v.calendar.today,view:v,busy:busy||!!active||!!visibleSettings,onReview:reviewSettings,
            onForecast:(forecast,after)=>run(()=>session.readPeakForecast({workspaceRevision:screen.workspaceRevision,forecast}),after),
            onTest:(exerciseId,after)=>run(()=>session.readPeakStrengthTest({workspaceRevision:screen.workspaceRevision,exerciseId}),after)}),'peak-event'),
        v&&managingProgram&&section('Training schedule',h(ScheduleSettings,{
            key:v.plan.id+':'+v.plan.revision,view:v,busy:busy||!!active||!!visibleSettings,onReview:reviewSettings}),'schedule'),
        v&&page==='Coach'&&v.mode.canConfigure&&section('Saved training preferences',h(CoachPreferenceSummary,{plan:v.plan}),'preferences','coach'),
        v&&page==='Coach'&&v.mode.canConfigure&&section('Future training preferences',h(FutureIntentEditor,{
            key:v.plan.id+':'+v.plan.revision,plan:v.plan,busy:busy||!!active||!!visibleSettings,onReview:reviewSettings}),'limits','coach'),
        v&&page==='Coach'&&v.mode.canConfigure&&section('Future programming',h(FutureTopologyEditor,{
            key:'topology:'+v.plan.id+':'+v.plan.revision,plan:v.plan,busy:busy||!!active||!!visibleSettings,onReview:reviewFutureTopology}),'programming','coach'),
        v&&page==='Coach'&&v.mode.canConfigure&&section('Phase strategy',h(FuturePhaseStrategyEditor,{
            key:'phase-strategy:'+v.plan.id+':'+v.plan.revision,plan:v.plan,busy:busy||!!active||!!visibleSettings,onReview:reviewSettings}),'phase','coach'),
        v&&page==='Coach'&&v.mode.canConfigure&&section('Coaching permissions',h(CoachSettings,{
            key:v.plan.id+':'+v.plan.revision,mode:v.mode,busy:busy||!!active||!!visibleSettings,onReview:reviewSettings}),'permissions','coach'),
        v&&page==='Coach'&&coachHasVolume&&
            section('Volume experiment',h(VolumeExperimentPanel,{key:v.plan.id+':'+v.plan.revision,
                report:volumeReport?.revision===screen.workspaceRevision&&volumeReport.planId===v.plan.id?volumeReport.result:null,
                busy:busy||!!visibleSettings,onRead:()=>run(()=>session.readVolumeExperiment({workspaceRevision:screen.workspaceRevision}),result=>
                    setVolumeReport({revision:screen.workspaceRevision,planId:v.plan.id,result})),onReview:reviewSettings,
                weekId:v.plan.weeks.at(-1).id,canExperiment:v.plan.weeks.every(w=>w.status==='completed')&&v.plan.continuous.permissions.volume===true,
                hasExperiment:[...(v.plan.archivedBlocks??[]).flatMap(b=>b.weeks),...v.plan.weeks].some(w=>w.volumeExperiment),
                onCancelCandidates:()=>setVolumeCandidates(null),
                candidateReport:volumeCandidates?.revision===screen.workspaceRevision&&volumeCandidates.planId===v.plan.id?volumeCandidates.result:null,
                onChange:selection=>{setVolumeCandidates(null);setSettingsReview(null);return run(()=>session.reviewVolumeChange({workspaceRevision:screen.workspaceRevision,selection}),result=>{
                    if(result.status==='operation_review')setSettingsReview(result);
                    else if(result.status==='volume_candidates_ready')setVolumeCandidates({revision:screen.workspaceRevision,planId:v.plan.id,result});
                });}}),'volume','coach'),
        showSettingsReview&&visibleSettings&&section(workoutReviewPreferences?'Review workout permissions':prescriptionEditReview?'Review exercise changes':restEditReview?'Review programmed rest':orderEditReview?'Review exercise order':pairEditReview?'Review exercise pairing':volumeDecisionReview?'Review volume decision':removalReview?(visibleSettings.proposal.transition?.record?.interior?'Review interior deload removal':'Review final deload removal'):reconstruction?'Review '+label(visibleSettings.proposal.operation):'Review plan settings',h(UiReviewBody,{'data-settings-review':true,ref:reviewAnchor,tabIndex:-1,role:'region','aria-label':'Reviewed plan proposal'},
            h('p',null,removalReview?'Only the listed unissued recovery weeks and their scheduled sessions will be removed. All remaining weeks and recorded workouts are retained.':reconstruction?'Review the exact proposed weeks before applying. The source plan and recorded workouts remain protected.':
                prescriptionEditReview?'Only the selected future exercise changes. Completed workouts and other exercises stay the same.':
                visibleSettings.proposal.transition?.phaseSelection?'Review the new phase, its working sets, lift exposures and session capacity. Completed workouts stay unchanged.':
                visibleSettings.proposal.transition?.automaticRecovery?'Review the proposed recovery or restoration prescriptions. Completed workouts and the productive baseline stay protected.':
                visibleSettings.proposal.transition?.futureTopologyConsent?'Review the reconstructed future exercises and muscle volume. Completed workouts stay unchanged.':
                visibleSettings.proposal.transition?.coachMaintenanceRequest?'Review the proposed productive week, including any effort changes. Completed workouts stay unchanged.':'Only the changes shown below will be applied. Completed workouts and planned sets stay the same.'),
            visibleSettings.proposal.transition?.phaseSelection&&h('div',{className:'wpb-coach-phase-decision','data-coach-phase-transition':true},
                h('h3',null,phaseTitle(visibleSettings.proposal.transition.phaseSelection.fromPhase)+' → '+phaseTitle(visibleSettings.proposal.transition.phaseSelection.nextPhase)),
                h('p',null,visibleSettings.proposal.transition.phaseSelection.productiveWeeks+' completed productive weeks · '+visibleSettings.proposal.transition.phaseSelection.weeks+' reviewed future weeks'),
                h('div',{className:'wpb-coach-phase-dose-hero'},
                    h('p',{className:'wpb-rewrite-coach-dose','data-phase-dose-summary':true},[visibleSettings.proposal.diff[0]?.previousSets,...visibleSettings.proposal.diff.map(d=>d.proposedSets)].join(' → ')+' weekly working sets')),
                h('p',null,'Check how your training volume and main lifts will change in the next phase.'),
                visibleSettings.proposal.transition.phaseSelection.requiredAnchors.length>0&&h('details',{className:'wpb-coach-phase-anchors'},
                    h(UiSummary,{variant:'disclosure'},'Required strength exposures · '+visibleSettings.proposal.transition.phaseSelection.requiredAnchors.length),
                    visibleSettings.proposal.transition.phaseSelection.requiredAnchors.map(a=>h('p',{key:a.slotId},exerciseName(a.exerciseId)+' · '+label(a.dayId)+' · '+a.sets+' productive baseline sets')))),
            visibleSettings.proposal.transition?.phaseSelection&&(()=>{
                const plan=visibleSettings.proposal.plan,history=planWeekHistory(plan),last=history.at(-1),
                    round=history.filter(w=>w.blockId===last.blockId),decision=round[0]?.coachPhaseDecision,
                    selection=visibleSettings.proposal.transition.phaseSelection;
                if(!decision?.nativeReplay)return null;
                const baseline=history.find(w=>w.id===selection.productiveDoseBaselineWeekId);
                if(!baseline)return null;
                return h('div',{className:'wpb-coach-phase-evidence','data-native-phase-review':decision.nextPhase},
                    h('h3',null,'Training plan for this phase'),
                    Object.entries(plan.preferences.musclePriorities??{}).some(([,p])=>['high','specialization','primary'].includes(p))&&
                        h('details',{'data-phase-retained-priorities':true},h(UiSummary,{variant:'disclosure'},'Retained muscle priorities'),
                            h('p',null,'Your muscle priorities stay the same. The next phase has its own volume and effort targets. Peak training does not replace your regular training volume.'),
                            h('ul',null,Object.entries(plan.preferences.musclePriorities).filter(([,p])=>['high','specialization','primary'].includes(p)).map(([m,p])=>
                                h('li',{key:m,'data-phase-retained-priority':m,'data-priority':p},label(m)+' · '+label(p))))),
                    h('p',{'data-phase-productive-baseline':baseline.id},'Regular training: Week '+baseline.absoluteWeek+' · '+baseline.audit.workingSets+' working sets'),
                    h('ul',{className:'wpb-coach-phase-evidence-weeks'},decision.evidenceWeekIds.map(id=>{
                        const w=history.find(x=>x.id===id);
                        return h('li',{key:id,'data-phase-evidence-week':id},'Week '+w.absoluteWeek+' · '+w.sessions.length+' completed workouts');
                    })),
                    round.map(w=>h('details',{key:w.id,'data-native-phase-week':w.id,'data-phase-working-sets':w.audit.workingSets,open:w===round[0]},
                        h(UiSummary,{variant:'disclosure'},'Week '+w.absoluteWeek+' · '+w.audit.workingSets+' working sets'),
                        h('details',null,h(UiSummary,{variant:'disclosure'},'Direct muscle volume'),
                            h('ul',null,w.audit.ledgers.filter(t=>t.id.startsWith('direct.')).map(t=>h('li',{key:t.id,'data-phase-direct-dose':t.id,
                                'data-phase-baseline-dose':baseline.audit.ledgers.find(x=>x.id===t.id)?.actual??0,'data-phase-proposed-dose':t.actual,
                                'data-phase-dose-min':t.min,'data-phase-dose-max':t.max},
                                label(t.id.slice(7).replaceAll('_',' '))+': '+(baseline.audit.ledgers.find(x=>x.id===t.id)?.actual??0)/1000+' → '+t.actual/1000+' direct sets · Reviewed phase range: '+t.min/1000+'–'+t.max/1000+' sets')))),
                        w.sessions.map(s=>h('details',{key:s.dayId,'data-phase-day':s.dayId},
                            h(UiSummary,{variant:'disclosure'},label(s.intent??s.dayId)+' · '+s.exercises.reduce((n,e)=>n+e.sets,0)+' sets'),
                            (()=>{const a=w.audit.days.find(d=>d.dayId===s.dayId),l=w.constructionLimits?.days?.find(d=>d.dayId===s.dayId);
                                if(!a||!l)return null;
                                return h('p',{'data-phase-capacity':s.dayId,'data-audited-seconds':a.seconds,'data-maximum-seconds':l.maximumSeconds,
                                    'data-visits':a.visits,'data-max-visits':l.maxVisits,'data-barbell-visits':a.barbellVisits,'data-max-barbell-visits':l.maxBarbellVisits},
                                    'Estimated '+Math.ceil(a.seconds/60)+' of '+Math.floor(l.maximumSeconds/60)+' minutes · '+a.visits+' of '+l.maxVisits+' exercises · '+a.barbellVisits+' of '+l.maxBarbellVisits+' barbell exercises');})(),
                            h('ul',null,s.exercises.map(e=>h('li',{key:e.slotId,'data-phase-exercise':e.slotId,'data-phase-exercise-id':e.exerciseId,
                                'data-phase-exercise-sets':e.sets,'data-phase-exercise-rir':e.prescription.rir,'data-phase-exercise-rest':e.prescription.restSeconds,
                                'data-phase-exercise-reps':e.prescription.reps.join(':'),'data-phase-exercise-role':e.prescription.role},
                                exerciseName(e.exerciseId)+' · '+e.sets+' sets × '+e.prescription.reps.join('–')+' reps · '+e.prescription.rir+' RIR · '+e.prescription.restSeconds+' s rest'+(e.prescription.role==='primary_strength'?' · Required primary lift':e.prescription.role==='secondary_strength'?' · Secondary strength exposure':'')))))))));
            })(),
            visibleSettings.proposal.transition?.automaticRecovery&&(()=>{
                const plan=visibleSettings.proposal.plan,weeks=planWeekHistory(plan),next=weeks.at(-1),d=next.coachRecoveryDecision;
                if(!d?.nativeReplay)return null;
                const evidence=d.evidenceWeekIds.map(id=>weeks.find(w=>w.id===id)),prior=evidence.at(-1),
                    restoring=d.action==='review_productive_restoration',productive=restoring?evidence[0]:prior;
                if(!prior||!productive)return null;
                const bySlot=w=>new Map(w.sessions.flatMap(s=>s.exercises.map(e=>[e.slotId,e]))),a=bySlot(prior),b=bySlot(productive);
                const assessment=visibleSettings.proposal.transition.adaptation?.assessment;
                return h('div',{'data-native-recovery-review':d.action},
                    h('h3',null,restoring?'Restore productive training':'Review a recovery week'),
                    h('p',null,restoring?'Return to your regular training volume after recovery.':'Train a little less during recovery. Your regular training plan is preserved.'),
                    h('p',{'data-recovery-working-sets':true,className:'wpb-rewrite-coach-dose'},prior.audit.workingSets+' → '+next.audit.workingSets+' working sets'),
                    h('p',{'data-recovery-productive-baseline':productive.id,className:'wpb-rewrite-support'},'Regular training: Week '+productive.absoluteWeek+' · '+productive.audit.workingSets+' working sets'),
                    assessment?.status==='coach_assessment_ready'&&Array.isArray(assessment.evidence)&&
                        h('details',{open:true,'data-recovery-observed-evidence':assessment.reason},h(UiSummary,{variant:'disclosure'},'Why Coach recommends this'),
                            h('p',null,assessment.reason==='REPEATED_BROAD_HARD_MISSES'?
                                'Across two completed productive weeks, at least a quarter of comparable sets fell below the prescribed rep range despite reaching the effort target, across multiple exercises.':
                                assessment.reason==='COMPLETED_RECOVERY_WITHOUT_HARD_MISSES'?
                                'The completed recovery week had no comparable below-target hard misses. This supports reviewing a return to productive training, not proof of physiological recovery.':
                                'Review the completed training evidence below.'),
                            h('ul',null,assessment.evidence.map(e=>h('li',{key:e.weekId,'data-recovery-observed-week':e.weekId,
                                'data-planned':e.planned,'data-performed':e.performed,'data-comparable':e.comparable,'data-hard-misses':e.hardMisses,
                                'data-affected-exercises':new Set(e.signals.map(s=>s.slotId)).size},
                                'Week '+(weeks.find(w=>w.id===e.weekId)?.absoluteWeek??'—')+' · '+e.performed+' of '+e.planned+' sets completed · '+e.hardMisses+' of '+e.comparable+' comparable sets below target at prescribed effort · '+new Set(e.signals.map(s=>s.slotId)).size+' affected exercise slots'))),
                            h('p',{className:'wpb-rewrite-support'},'This is a training review based on logged sets, not a medical assessment.')),
                    Object.entries(plan.preferences.musclePriorities??{}).some(([,p])=>['high','specialization','primary'].includes(p))&&
                        h('details',{'data-recovery-retained-priorities':true},h(UiSummary,{variant:'disclosure'},'Retained muscle priorities'),
                            h('p',null,'Recovery temporarily changes training dose, not your selected muscle priorities. Review the productive baseline and the proposed dose below.'),
                            h('ul',null,Object.entries(plan.preferences.musclePriorities).filter(([,p])=>['high','specialization','primary'].includes(p)).map(([m,p])=>
                                h('li',{key:m,'data-recovery-retained-priority':m,'data-priority':p},label(m)+' · '+label(p))))),
                    restoring&&next.sessions.some(s=>s.exercises.some(e=>b.get(e.slotId)?.prescription.rir!==e.prescription.rir))&&
                        h('p',{'data-recovery-effort-reset':true},'Productive volume returns, with opening-week effort targets for the new block. Prior effort targets are shown below.'),
                    d.nativeReplay.sourceActiveFirstWeekId!==undefined&&h('p',{'data-recovery-rolling-history':true},
                        (plan.archivedBlocks??[]).reduce((n,b)=>n+b.weeks.length,0)+' archived weeks retained · '+plan.weeks.length+' active weeks · '+weeks.length+' total weeks.'),
                    h('ul',null,evidence.map(w=>{
                        const archived=!plan.weeks.some(x=>x.id===w.id);
                        return h('li',{key:w.id,'data-recovery-evidence-week':w.id,'data-evidence-archived':archived?'true':'false'},
                            'Week '+w.absoluteWeek+' · '+phaseTitle(w.phase)+' · '+w.sessions.length+' completed workouts'+(archived?' · Archived history':''));
                    })),
                    h('details',{open:true,'data-recovery-capacity-review':true},h(UiSummary,{variant:'disclosure'},'Workout time and equipment'),
                        next.sessions.map(s=>{const a=next.audit.days.find(d=>d.dayId===s.dayId),l=next.constructionLimits?.days?.find(d=>d.dayId===s.dayId);
                            if(!a||!l)return null;
                            return h(CoachAuditRow,{key:s.dayId,'data-recovery-capacity':s.dayId,'data-audited-seconds':a.seconds,'data-maximum-seconds':l.maximumSeconds,
                                'data-visits':a.visits,'data-max-visits':l.maxVisits,'data-barbell-visits':a.barbellVisits,'data-max-barbell-visits':l.maxBarbellVisits,
                                title:label(s.intent??s.dayId),value:'Estimated '+Math.ceil(a.seconds/60)+' of '+Math.floor(l.maximumSeconds/60)+' minutes',
                                detail:a.visits+' of '+l.maxVisits+' exercises · '+a.barbellVisits+' of '+l.maxBarbellVisits+' barbell exercises'});})),
                    h('details',{open:true},h(UiSummary,{variant:'disclosure'},'Reviewed exercise prescriptions'),
                        h('ul',null,next.sessions.flatMap(s=>s.exercises.map(e=>h('li',{key:e.slotId,'data-recovery-exercise':e.slotId,
                            'data-previous-sets':a.get(e.slotId)?.sets,'data-productive-sets':b.get(e.slotId)?.sets,'data-proposed-sets':e.sets,
                            'data-proposed-rir':e.prescription.rir,'data-rest-seconds':e.prescription.restSeconds,
                            'data-previous-rir':a.get(e.slotId)?.prescription.rir,'data-productive-rir':b.get(e.slotId)?.prescription.rir,
                            'data-rep-min':e.prescription.reps[0],'data-rep-max':e.prescription.reps[1],'data-recovery-exercise-role':e.prescription.role},
                            exerciseName(e.exerciseId)+(e.prescription.role==='primary_strength'?' · Required primary lift':e.prescription.role==='secondary_strength'?' · Secondary strength exposure':'')+' · '+a.get(e.slotId)?.sets+' → '+e.sets+' sets · '+e.prescription.reps[0]+'–'+e.prescription.reps[1]+' reps · '+a.get(e.slotId)?.prescription.rir+' → '+e.prescription.rir+' RIR · '+e.prescription.restSeconds+' s rest'+
                            (restoring?' · Previous productive effort: '+b.get(e.slotId)?.prescription.rir+' RIR':'')))))),
                    h('details',null,h('summary',null,'Direct muscle volume'),
                        h('ul',null,next.audit.ledgers.filter(t=>t.id.startsWith('direct.')).map(t=>{
                            const old=prior.audit.ledgers.find(x=>x.id===t.id)?.actual??0,base=productive.audit.ledgers.find(x=>x.id===t.id)?.actual??0;
                            return h(CoachAuditRow,{as:'li',key:t.id,'data-recovery-direct-dose':t.id,'data-previous-milli-sets':old,'data-productive-milli-sets':base,'data-proposed-milli-sets':t.actual,'data-recovery-dose-min':t.min,'data-recovery-dose-max':t.max,
                                title:label(t.id.slice(7).replaceAll('_',' ')),value:old/1000+' → '+t.actual/1000+' direct sets',
                                detail:'Productive baseline '+base/1000+' · Reviewed range: '+t.min/1000+'–'+t.max/1000+' sets'});
                        }))));
            })(),
            visibleSettings.proposal.transition?.coachMaintenanceRequest&&(()=>{
                const proposed=visibleSettings.proposal.plan,weeks=planWeekHistory(proposed),next=weeks.at(-1),decision=next.coachMaintenanceDecision,
                    prior=weeks.find(w=>w.id===decision?.sourceWeekId);
                if(!decision||!prior)return null;
                const before=new Map(prior.sessions.flatMap(s=>s.exercises.map(e=>[e.slotId,e]))),
                    changed=next.sessions.flatMap(s=>s.exercises).filter(e=>before.get(e.slotId)?.prescription.rir!==e.prescription.rir),
                    priorDose=new Map(prior.audit.ledgers.filter(t=>t.id.startsWith('direct.')).map(t=>[t.id,t.actual])),
                    newDose=next.audit.ledgers.filter(t=>t.id.startsWith('direct.')),
                    exactDose=priorDose.size===newDose.length&&newDose.every(t=>priorDose.get(t.id)===t.actual);
                const bridge=decision.action==='review_evidence_maintenance';
                const assessment=visibleSettings.proposal.transition.adaptation?.assessment;
                const resumed=!bridge&&prior.coachMaintenanceDecision?.action==='review_evidence_maintenance';
                return h('div',{'data-native-maintenance-review':true,'data-maintenance-action':decision.action},
                    h('h3',null,bridge?'Complete another week':'Continue training'),
                    h('p',{className:'wpb-rewrite-coach-dose','data-maintenance-working-sets':true},prior.audit.workingSets+' → '+next.audit.workingSets+' working sets'),
                    h('p',null,exactDose?'Direct muscle volume is retained.':'Review the changed direct muscle volume before accepting.'),
                    h('p',null,changed.length?changed.length+' exercise effort targets change for the next week.':'Prescribed effort targets are unchanged.'),
                    h('p',null,bridge?'Evidence: one completed restored productive week. Keep the exact prescriptions while collecting a second comparable week. This is not an adaptive increase or clearance to train harder. Recorded workouts are not changed.':'Evidence: two completed training weeks. Recorded workouts are not changed.'),
                    resumed&&assessment?.state==='maintain'&&h('div',{'data-post-recovery-resumed-evidence':true},
                        h('h4',null,'Two fresh productive weeks completed'),
                        h('p',null,'The restored week and the following evidence week now support ordinary coaching review. Earlier recovery and pre-recovery misses are not counted in this decision. Load progression still depends on each exercise’s verified sets and equipment.'),
                        h('ul',null,assessment.evidence.map(e=>h('li',{key:e.weekId,'data-resumed-evidence-week':e.weekId,
                            'data-performed':e.performed,'data-comparable':e.comparable,'data-hard-misses':e.hardMisses},
                            'Week '+weeks.find(w=>w.id===e.weekId)?.absoluteWeek+' · '+e.performed+' completed sets · '+e.hardMisses+' comparable hard misses')))),
                    decision.sourceActiveFirstWeekId!==undefined&&h('p',{'data-maintenance-rolling-history':true},
                        (proposed.archivedBlocks??[]).reduce((n,b)=>n+b.weeks.length,0)+' archived weeks retained · '+proposed.weeks.length+' active weeks · '+weeks.length+' total weeks.'),
                    h('ul',null,decision.evidenceWeekIds.map(id=>{const w=weeks.find(x=>x.id===id),archived=!proposed.weeks.some(x=>x.id===id);
                        return h('li',{key:id,'data-maintenance-evidence-week':true,'data-evidence-week-id':id,'data-evidence-archived':archived?'true':'false'},
                            'Week '+w.absoluteWeek+' · '+w.sessions.length+' completed workouts'+(archived?' · Archived history':''));})),
                    h('details',null,h(UiSummary,{variant:'disclosure'},'Direct muscle volume by muscle'),
                        h('ul',null,[...new Set([...priorDose.keys(),...newDose.map(t=>t.id)])].sort().map(id=>{
                            const previous=priorDose.get(id)??0,proposed=newDose.find(t=>t.id===id)?.actual??0;
                            return h('li',{key:id,'data-maintenance-direct-dose':id,'data-previous-milli-sets':previous,'data-proposed-milli-sets':proposed},
                                label(id.slice(7).replaceAll('_',' '))+': '+previous/1000+' → '+proposed/1000+' direct sets');
                        }))),
                    h('details',{open:true},h('summary',null,'Week '+next.absoluteWeek+' workout breakdown'),
                        next.sessions.map(s=>h('details',{key:s.dayId,'data-maintenance-day':true},
                            h('summary',null,label(s.intent??s.dayId)+' · '+s.exercises.length+' exercises · '+s.exercises.reduce((n,e)=>n+e.sets,0)+' working sets'),
                            (()=>{const a=next.audit.days.find(d=>d.dayId===s.dayId),l=next.constructionLimits?.days?.find(d=>d.dayId===s.dayId);
                                if(!a||!l)return null;
                                return h('p',{'data-maintenance-capacity':s.dayId,'data-audited-seconds':a.seconds,'data-maximum-seconds':l.maximumSeconds,
                                    'data-visits':a.visits,'data-max-visits':l.maxVisits,'data-barbell-visits':a.barbellVisits,'data-max-barbell-visits':l.maxBarbellVisits},
                                    'Estimated '+Math.ceil(a.seconds/60)+' of '+Math.floor(l.maximumSeconds/60)+' minutes · '+a.visits+' of '+l.maxVisits+' exercises · '+a.barbellVisits+' of '+l.maxBarbellVisits+' barbell exercises');})(),
                            h('ul',null,s.exercises.map(e=>h('li',{key:e.slotId,'data-maintenance-exercise':e.slotId,'data-exercise-id':e.exerciseId,'data-working-sets':e.sets},
                                exerciseName(e.exerciseId)+' · '+e.sets+' sets × '+e.prescription.reps[0]+'–'+e.prescription.reps[1]+' reps · '+e.prescription.rir+' RIR · '+e.prescription.restSeconds+' s rest'))),
                            ...(s.executionGroups??[]).map(g=>h('div',{key:g.id,'data-maintenance-pair':g.id,'data-pair-kind':g.kind,
                                'data-pair-rounds':g.schedule?.rounds??0,'data-pair-transition':g.schedule?.transitionSeconds??0,'data-pair-wait':g.schedule?.waitSeconds??0},
                                h('h4',null,g.kind==='ordered_sequence'?'Sequential pair':'Alternating superset'),
                                h('p',null,g.kind==='ordered_sequence'?'Finish all sets of the first exercise before starting the second. Keep ordinary rest.':
                                    g.schedule.rounds+' rounds · '+g.schedule.transitionSeconds+' s transition · '+g.schedule.waitSeconds+' s between rounds'),
                                h('ol',null,g.optionIds.map(id=>{const e=s.exercises.find(x=>x.slotId===id);return h('li',{key:id,
                                    'data-maintenance-pair-member':id,'data-working-sets':e.sets,'data-rest-seconds':e.prescription.restSeconds},
                                    exerciseName(e.exerciseId)+' · '+e.sets+' sets · '+e.prescription.restSeconds+' s prescribed rest');}))))))),
                    changed.length>0&&h('details',null,h(UiSummary,{variant:'disclosure'},'Changed effort targets'),h('ul',null,changed.map(e=>h('li',{key:e.slotId},exerciseName(e.exerciseId)+' · '+label(next.sessions.find(s=>s.exercises.some(x=>x.slotId===e.slotId)).dayId)+' · '+before.get(e.slotId).prescription.rir+' → '+e.prescription.rir+' RIR')))));
            })(),
            visibleSettings.proposal.transition?.adaptation?.volumeExperiment&&h('div',{'data-volume-experiment-change-review':true},
                h('h3',null,visibleSettings.proposal.transition.adaptation.volumeExperiment.disposition==='reverse'?'Remove the experimental set':'Add one experimental set'),
                h('p',null,'All unrelated prescriptions are retained. This changes only the reviewed future week; completed training is unchanged.'),
                h('p',null,visibleSettings.proposal.transition.adaptation.originalSets+' → '+visibleSettings.proposal.transition.adaptation.proposedSets+' weekly working sets')),
            volumeDecisionReview&&h('div',{'data-volume-decision-review':true},
                h('h3',null,label(visibleSettings.proposal.diff[0].record.disposition)),
                h('p',null,'Observed outcome: '+label(visibleSettings.proposal.diff[0].record.outcome.outcome)),
                h('p',null,'This records your acknowledgement only. It changes no prescribed work or historical actuals.')),
            visibleSettings.proposal.transition?.generatedPairReview&&h('div',{'data-generated-pair-review':true},
                h('h3',null,'Generated '+label(visibleSettings.proposal.transition.generatedPairReview.kind)),
                h('p',null,'Original working sets and prescriptions are unchanged. Inspect each workout below.'),
                h('ul',null,visibleSettings.proposal.transition.generatedPairReview.weeks.map(w=>h('li',{key:w.absoluteWeek},'Week '+w.absoluteWeek+' · '+w.groups+' generated pairs · '+w.workingSets+' working sets · '+w.savedSeconds+' seconds saved')))),
            visibleSettings.proposal.transition?.supersetAdvisory?.weeks.some(w=>w.sessions.length>0)&&h('details',{'data-superset-advisory':true},
                h(UiSummary,{variant:'disclosure'},'Optional time-saving exercise pairs'),
                h('p',null,'These are suggestions only. Your planned sets, prescribed recovery and audited workout time remain unchanged. Use a pair only if both stations are available and the stated recovery is practical.'),
                visibleSettings.proposal.transition.supersetAdvisory.weeks.filter(w=>w.sessions.length).map(w=>h('div',{key:w.absoluteWeek},
                    h('h4',null,'Week '+w.absoluteWeek),
                    w.sessions.map(s=>h('div',{key:s.dayId},
                        h('p',null,label(s.dayId)+' · up to '+Math.round(s.potentialSavedSeconds/60*10)/10+' minutes potential savings'),
                        h('ul',null,s.pairs.map(p=>h('li',{key:p.slotIds.join(':')},
                            p.exerciseIds.map(id=>EXERCISES.find(e=>e.id===id)?.name??label(id)).join(' + ')+' · '+p.schedule.rounds+' rounds · allow '+p.schedule.transitionSeconds+' s per transition and '+p.schedule.waitSeconds+' s between rounds')))))))),
            visibleSettings.proposal.transition?.constrainedSessionReview&&h('div',{'data-constrained-session-review':true},
                h('h3',null,'Time-constrained training alternative'),
                h('p',null,'The original reference program could not be constructed within your selected time. This alternative prioritizes balanced coverage and focused work without changing your available time, required lifts or equipment. Estimated targets are not measured biological requirements.'),
                h('p',null,'Review the actual weekly shortfalls and exercise prescriptions before accepting. You can cancel and change duration or priorities instead.'),
                visibleSettings.proposal.transition.constrainedSessionReview.calfCoverageRepair&&h('div',{'data-calf-coverage-repair':true},
                    h('p',null,'Calf isolation is also scheduled on '+visibleSettings.proposal.transition.constrainedSessionReview.calfCoverageRepair.placement+' day. Time, equipment, priorities and other reference coverage are retained.'),
                    h('ul',null,visibleSettings.proposal.transition.constrainedSessionReview.calfCoverageRepair.rows.map(w=>h('li',{key:w.absoluteWeek,'data-calf-week':w.absoluteWeek,'data-calf-before':w.before,'data-calf-after':w.after,'data-calf-minimum':w.minimum??0},
                        'Week '+w.absoluteWeek+': '+w.before/1000+' → '+w.after/1000+' credited calf sets'+(w.minimum===null?'':' · estimated minimum '+w.minimum/1000))))),
                visibleSettings.proposal.transition.constrainedSessionReview.feasibilityReview&&h('div',{'data-constrained-coverage-advisory':true},
                    h('p',null,visibleSettings.proposal.transition.constrainedSessionReview.feasibilityReview.weeklyMinutes+' minutes available per week. A time-efficient plan is not necessarily a high-volume plan.'),
                    h('details',null,h(UiSummary,{variant:'disclosure'},'Time-efficient muscle coverage'),
                        h('p',null,'Four credited sets is a rough coaching reference for time-limited productive training, not a required or individually validated minimum. Direct sets and indirect credits remain separate.'),
                        h('ul',null,visibleSettings.proposal.transition.constrainedSessionReview.feasibilityReview.coverageScreen.map(w=>h('li',{key:w.absoluteWeek},
                            'Week '+w.absoluteWeek+': '+(w.belowReference.length?w.belowReference.map(t=>label(t.id.split('.')[1])+' '+(t.actual/1000)).join(', ')+' credited sets below reference':'All screened groups meet the advisory reference')))))),
                visibleSettings.proposal.transition.constrainedSessionReview.taperReview&&h('p',{'data-constrained-taper-review':true},
                    'Peak working sets: '+visibleSettings.proposal.transition.constrainedSessionReview.taperReview.beforeSets+' before peak → '+
                    visibleSettings.proposal.transition.constrainedSessionReview.taperReview.actualPeakSets.join(' → ')+'. '+
                    (visibleSettings.proposal.transition.constrainedSessionReview.taperReview.status==='reference_curve_taper_unresolved'?
                        'The reference taper could not fit the current coverage and lift requirements. Review your peak preferences, available time and required lifts before accepting.':
                        'The planned reduction is shown here; actual recovery still needs to guide training.')),
                visibleSettings.proposal.transition.constrainedSessionReview.weeks.map(w=>h('details',{key:w.absoluteWeek,open:w.absoluteWeek===1},
                    h('summary',null,'Week '+w.absoluteWeek+' · '+w.workingSets+' working sets · '+w.shortfalls.length+' reference shortfalls'),
                    h('ul',null,w.shortfalls.map(t=>h('li',{key:t.id},label(t.id.replaceAll('.',' '))+': '+(t.actual/1000)+' / '+(t.referenceMinimum/1000)+' estimated minimum; preferred '+(t.preferred/1000))))))),
            (visibleSettings.proposal.transition?.provisionalNearMissReview||visibleSettings.proposal.transition?.provisionalDirectFloorQuantization)&&
                h('div',{'data-reference-volume-review':true},
                    h('h3',null,'Estimated volume adjustments'),
                    h('p',null,'These are small changes to provisional coaching targets, not to measured biological minimums. Your preferred training volume, time, equipment and explicit requirements remain in force. Review the actual weekly work below before applying.'),
                    visibleSettings.proposal.transition.provisionalNearMissReview&&h('ul',null,
                        visibleSettings.proposal.transition.provisionalNearMissReview.entries.map(e=>h('li',{key:e.absoluteWeek+':'+e.id},
                            'Week '+e.absoluteWeek+' · '+label(e.id.replaceAll('.',' '))+': '+(e.minimum/1000)+' → '+(e.actual/1000)+' reference sets'))),
                    visibleSettings.proposal.transition.provisionalDirectFloorQuantization&&h('p',null,
                        'Whole-set reference floors: '+visibleSettings.proposal.transition.provisionalDirectFloorQuantization.targetIds.map(id=>label(id.replaceAll('.',' '))).join(', '))),
            visibleSettings.proposal.operation==='restart_archived'&&visibleSettings.proposal.transition?.representationChanges?.length>0&&
                h('details',{open:true},h(UiSummary,{variant:'disclosure'},'Archived prescription conversions'),
                    h('ul',null,visibleSettings.proposal.transition.representationChanges.map((r,i)=>h('li',{key:i},
                        'Week '+r.absoluteWeek+' · '+label(r.slotId)+' · '+label(r.field),
                        h('p',null,'Original: '+JSON.stringify(r.before??r.originalCue??null)),
                        h('p',null,'Replacement: '+JSON.stringify(r.after??null)),
                        r.legacySeconds!==undefined&&h('p',null,'Extra seconds: '+r.legacySeconds+' → '+r.rewriteSeconds),
                        r.orderedSequences?.length>0&&h('div',{'data-authored-finisher-review':true},
                            h('strong',null,'Authored finisher: Hammer curl → Reverse EZ-bar curl'),
                            h('p',null,'Complete all hammer curl sets before the reverse EZ-bar curl sets. Saved set counts, rest targets and order are retained; no superset time credit is applied.')),
                        r.conditionalOnActualRir!==undefined&&h('p',null,'Optional extension only if the verified final working set is at RIR '+r.conditionalOnActualRir+' or less and the base exposure is eligible.'))))),
            reconstruction?h('div',null,h(ReconstructionOverview,{proposal:visibleSettings.proposal}),
                h(ReconstructionWeekNavigation,{key:visibleSettings.approvalFingerprint,proposal:visibleSettings.proposal,busy}),visibleSettings.proposal.diff.map(d=>{
                const proposal=visibleSettings.proposal;
                const reviewedWeek=proposal.plan.weeks.find(w=>w.absoluteWeek===d.week);
                // Before rows are only shown when the matching source week is
                // explicitly known for an in-place Optimize/Refresh.
                const prior=['optimize','refresh'].includes(proposal.operation)&&v?.plan.id===proposal.sourcePlanId?
                    v.plan.weeks.find(w=>w.absoluteWeek===d.week):proposal.operation==='advance_future_topology'?v?.plan.weeks.at(-1):null;
                const fresh=['create_program','create_cycle','create_continuous'].includes(proposal.operation);
                return h(UiCard,{key:d.week,className:'wpb-rewrite-card','data-reviewed-week-card':d.week,tabIndex:-1},
                    h('h3',null,'Week '+d.week+(reviewedWeek?' · '+phaseTitle(reviewedWeek.phase):'')),
                    h('p',null,(fresh?'':d.previousSets+' → ')+d.proposedSets+' working sets'),
                    h('p',null,(d.added?.length??0)+' added · '+(d.removed?.length??0)+' removed · '+(d.changed?.length??0)+' changed slots'),
                    h(ReviewedTimeAndProtection,{week:reviewedWeek,prior,plan:proposal.plan}),
                    h(ReviewedWeekRoster,{week:reviewedWeek,plan:visibleSettings.proposal.plan}),
                    h(ReviewedProgrammingChanges,{diff:d,week:reviewedWeek,prior,plan:proposal.plan,priorPlan:prior?v.plan:null}),
                    d.doseComparison?.status!=='dose_comparison_ready'?h('p',null,'Detailed volume comparison unavailable'):
                        h(ReviewedDoseComparison,{comparison:d.doseComparison}));
            })):
            visibleSettings.proposal.operation==='rename_program'?h('div',{'data-program-name-review':true},
                h('p',null,'Only the display name changes. All prescribed and completed training stays intact.'),
                visibleSettings.proposal.diff.map(d=>h('p',{key:d.kind},d.from+' → '+d.to))):
            workoutReviewPreferences?h('div',{'data-workout-permissions-review':true},
                h('p',null,'Only future eligible workout reviews change. All weeks, equipment, progression, current prescriptions and actual history remain intact.'),
                visibleSettings.proposal.diff.map(d=>h('p',{key:d.kind},d.kind==='readinessMode'?'Readiness before workouts: '+readinessModeLabels[d.from]+' → '+readinessModeLabels[d.to]:workoutReviewLabels[d.kind]+': '+(d.from?'Enabled':'Disabled')+' → '+(d.to?'Enabled':'Disabled')))):
            visibleSettings.proposal.operation==='renew_531_wave'?h(NativeWaveAppendReview,{review:visibleSettings}):
            ['configure_training_max','rebind_percentage_equipment','recalibrate_percentage'].includes(visibleSettings.proposal.operation)?h(InitialPercentageBasisReview,{review:visibleSettings,plan:visibleSettings.proposal.plan}):
            visibleSettings.proposal.operation==='configure_peak_event'?h('div',{'data-peak-event-review':true},
                visibleSettings.proposal.plan.peakEvent?h(PeakEventAssessment,{assessment:visibleSettings.proposal.transition?.peakEvent,plan:visibleSettings.proposal.plan}):
                    h('p',null,'Clear the saved event only. Existing training dates, prescriptions and recorded workouts stay unchanged.')):
            prescriptionEditReview?h('div',{'data-program-prescription-review':true},visibleSettings.proposal.diff.map(d=>h('div',{key:d.weekId},
                h('p',null,'Week '+d.week+' · '+planExerciseName(visibleSettings.proposal.plan,d.exerciseId)),
                h(ProgramChangeComparison,{description:'Sets, reps and effort',before:d.from.sets+' × '+d.from.reps.join('–')+' · '+d.from.rir+' RIR',
                    after:d.to.sets+' × '+d.to.reps.join('–')+' · '+d.to.rir+' RIR'}),
                d.from.method!==d.to.method&&h(ProgramChangeComparison,{description:'Progression method',methodChange:true,before:label(d.from.method),after:label(d.to.method)}),
                h('p',{className:'wpb-program-change-impact'},'Weekly working sets '+d.previousSets+' → '+d.proposedSets+'; estimated workout time '+d.beforeSeconds+' → '+d.afterSeconds+' seconds.'),
                d.from.method!==d.to.method&&h('p',{className:'wpb-rewrite-support'},'Changing how weights progress may require reviewing your starting weight.'),
                h('p',null,'Weight progression continues from your recorded workouts.'),
                visibleSettings.proposal.plan.continuous&&d.from.method!==d.to.method&&h('p',{'data-continuous-week-method-review':true},
                    'Only this week changes. The next week and Coach renewal keep their original progression method.'),
                d.methodReset===true&&h('p',{'data-canonical-method-reset-review':true},
                    'This restores the original scheduled progression method. Your exercise identity, working sets, effort and programmed rest stay unchanged.'),
                (()=>{const day=visibleSettings.proposal.plan.weeks.find(w=>w.id===d.weekId)?.sessions.find(s=>s.dayId===d.dayId);
                    const group=day?.executionGroups?.find(g=>g.optionIds.includes(d.slotId));
                    if(!group||d.from.method===d.to.method)return null;
                    if(group.kind==='ordered_sequence')return h('p',{'data-retained-sequential-method':true},
                        'Your sequential pair keeps its original exercise order, working sets and rest. Each exercise progresses independently.');
                    if(group.kind==='superset'&&group.schedule)return h('p',{'data-retained-alternating-method':true},
                        'Your superset keeps '+group.schedule.rounds+' alternating rounds, the '+group.schedule.transitionSeconds+
                        '-second transition and '+group.schedule.savedSeconds+' seconds of planned time savings. Working sets, exercise order and rest stay unchanged. Each exercise progresses independently.');
                    return null;})(),
                h(RetainedPersonalReviewDetails,{plan:visibleSettings.proposal.plan,d,kind:'prescription'}),
                d.ledgerChanges.length>0&&h('ul',null,d.ledgerChanges.map(t=>h('li',{key:t.id},label(t.id.replaceAll('.',' '))+': '+t.from/1000+' → '+t.to/1000)))))):
            restEditReview?h('div',{'data-program-rest-review':true},visibleSettings.proposal.diff.map(d=>h('div',{key:d.weekId},
                h('p',null,'Week '+d.week+' · '+planExerciseName(visibleSettings.proposal.plan,d.exerciseId)),
                h(ProgramChangeComparison,{description:'Rest between sets',before:d.from+' seconds',after:d.to+' seconds'}),
                h('p',{className:'wpb-program-change-impact'},'Estimated workout time '+d.beforeSeconds+' → '+d.afterSeconds+' seconds; '+d.proposedSets+' working sets unchanged.'),
                h(RetainedPersonalReviewDetails,{plan:visibleSettings.proposal.plan,d,kind:'rest'})))):
            orderEditReview?h('div',{'data-exercise-order-review':true},
                h('p',null,'Only exercise order changes. Sets, reps, effort and estimated workout time stay the same.'),
                visibleSettings.proposal.diff.map(d=>{const names=new Map(visibleSettings.proposal.plan.weeks.find(w=>w.id===d.weekId).sessions.find(s=>s.dayId===d.dayId).exercises.map(e=>[e.slotId,planExerciseName(visibleSettings.proposal.plan,e.exerciseId)]));
                    return h('div',{key:d.weekId},h('p',null,'Week '+d.week+' · '+d.previousSets+' working sets'),
                        h(ProgramOrderComparison,{before:d.beforeOrder,after:d.afterOrder,names}));})):
            visibleSettings.proposal.operation==='edit_exercise_pair'?h('div',{'data-pair-edit-review':true},
                h('p',null,'No working sets or exercise prescriptions changed.'),
                visibleSettings.proposal.diff.map(d=>{
                    const plan=visibleSettings.proposal.plan,session=plan.weeks.find(w=>w.id===d.weekId)?.sessions.find(s=>s.dayId===d.dayId);
                    const names=new Map((session?.exercises??[]).map(e=>[e.slotId,planExerciseName(plan,e.exerciseId)]));
                    return h('div',{key:d.weekId},h('p',null,'Week '+d.week+' · '+label(d.from)+' → '+label(d.to)+' · '+d.previousSets+' sets · '+Math.round(d.beforeSeconds/60)+' → '+Math.round(d.afterSeconds/60)+' min'),
                        h(ProgramOrderComparison,{before:d.beforeOrder,after:d.afterOrder,names,afterLabel:'Reviewed order:'}));
                }),
                !visibleSettings.proposal.transition.recipeUpdated&&h('p',null,'Rebuilding your plan later may require another review. This change will not overwrite your original plan.')):
            visibleSettings.proposal.operation==='configure_phase_strategy'?h('div',{'data-phase-strategy-review':true},
                h('p',null,'Training goal: '+label(visibleSettings.proposal.transition.phaseStrategyReview.before.goal)+' → '+label(visibleSettings.proposal.transition.phaseStrategyReview.after.goal)),
                ...Object.entries(visibleSettings.proposal.transition.phaseStrategyReview.after.phaseStrategy.weeksByPhase).map(([p,n])=>h('p',{key:p},phaseTitle(p)+': '+(visibleSettings.proposal.transition.phaseStrategyReview.before.phaseStrategy?.weeksByPhase?.[p]??'Not configured')+' → '+n+' weeks')),
                h('p',null,visibleSettings.proposal.transition.phaseStrategyReview.readiness.nextPhase?'Eligible for a separate '+phaseTitle(visibleSettings.proposal.transition.phaseStrategyReview.readiness.nextPhase)+' programming review.':label(visibleSettings.proposal.transition.phaseStrategyReview.readiness.reason??'Further evidence required')),
                h('p',null,'Save strategy only. No existing or future training is generated or changed by this approval.')):
            visibleSettings.proposal.operation==='configure_future_intent'?h('div',{'data-future-intent-draft-review':true},
                h('p',null,visibleSettings.proposal.transition.proposed?'Save this draft only. No current prescription or renewal is changed.':'Discard the saved draft. Current training is unchanged.'),
                ...Object.entries(visibleSettings.proposal.transition.proposed?.proposed??{}).map(([key,n])=>h('p',{key},futureFieldLabel[key]+': '+futureValueText(visibleSettings.proposal.transition.proposed.before[key],key)+' → '+futureValueText(n,key)))):
            removalReview?h('div',null,h('ul',null,visibleSettings.proposal.diff.map(d=>h('li',{key:d.weekId},
                'Week '+d.absoluteWeek+' · '+d.previousSets+' → '+d.proposedSets+' working sets (removed)'))),
                visibleSettings.proposal.transition?.record?.interior&&h('div',{'data-interior-deload-mapping':true},
                    h('p',null,'Later weeks have passed reconstruction with identical prescriptions. Their stable week IDs are retained; only their position changes.'),
                    visibleSettings.proposal.transition.record.retainedWeekMapping.map(d=>h('p',{key:d.weekId,'data-deload-retained-week':d.weekId},'Week '+d.from+' → '+d.to+' · '+d.workingSets+' working sets retained')))):
            visibleSettings.proposal.operation==='configure_continuous'?
                h('ul',null,Object.entries(visibleSettings.proposal.plan.continuous.permissions).map(([id,value])=>
                    h('li',{key:id},label(id)+': '+(value?'Allowed':'Not allowed')))):
                h('div',null,
                    visibleSettings.proposal.transition?.redistribution&&h('p',{'data-availability-review':true},
                        visibleSettings.proposal.transition.redistribution.confirmedSessions+' sessions fit confirmed dates; '+
                        visibleSettings.proposal.transition.redistribution.provisionalSessions+' provisional sessions after the horizon.'),
                    h('details',{open:true},h('summary',null,visibleSettings.proposal.diff.length+' reviewed changes'),
                        ['reschedule_calendar','configure_calendar'].includes(visibleSettings.proposal.operation)?
                            h(CalendarReviewRows,{proposal:visibleSettings.proposal}):
                            h('ul',null,visibleSettings.proposal.diff.map((d,i)=>h('li',{key:i},
                                label(d.kind??d.status??'Schedule change')+' · '+(d.from??'Flexible')+' → '+(d.to??'Flexible')+
                                (d.availability?' · '+label(d.availability):'')+
                                (d.restoredSkip?' · Original skip retained: '+d.restoredSkip.skipReason:'')))))),

            visibleSettings.proposal.transition?.adaptation?.action==='review_evidence_maintenance'&&h('p',{'data-evidence-maintenance-review':true},'Keep your current workout targets for another week. Coach needs two comparable completed training weeks before recommending a change. Review and approve this week to continue.'),
            visibleSettings.proposal.operation==='advance_future_topology'?h(FutureTopologyConsent,{key:visibleSettings.approvalFingerprint,review:visibleSettings,busy,onApply:applySettings}):
            visibleSettings.proposal.operation==='advance_future_intent'?h(FutureIntentConsent,{key:visibleSettings.approvalFingerprint,review:visibleSettings,busy,onApply:applySettings}):
            queuedReview?h(QueuedRoundConsent,{key:visibleSettings.approvalFingerprint,review:visibleSettings,busy,onApply:applySettings}):
                action(removalReview?'Remove reviewed deload':reconstruction?'Apply reviewed plan':'Apply reviewed settings',()=>applySettings(),busy,'primary'),
            action('Cancel review',cancelPlanReview,busy,'text'))),
        !creatingPlan&&!focusedScheduledReview&&!focusedScheduledPreparation&&['Program','Coach','Plan','Home','Settings'].includes(page)&&undoRevision===screen?.workspaceRevision&&action(['Program','Coach','Settings'].includes(page)?'Undo last settings change':'Undo last plan change',undoSettings,busy),
        currentEquipment&&page==='Home'&&!active&&h('div',{'data-scheduled-preparation':true,hidden:focusedScheduledReview,ref:scheduledPreparationAnchor,tabIndex:-1},section('Workout setup',
            h('form',{className:'wpb-scheduled-setup-form',onSubmit:reviewStart,onChange:()=>{session.invalidateStartReview();setPreview(null);setArchivedReview(null);if(startLoadIssue)setMessage('');}},
                h('div',{className:'wpb-scheduled-setup-overview','data-start-setup-overview':true},
                    h('h3',null,sessionName(v.nextSession?.session)),
                    h('p',null,equipment.bindings.length+' '+(equipment.bindings.length===1?'exercise':'exercises')+' to review'),
                    h(WorkoutDurationChoice,{busy,onInvalidate:()=>setPreview(null)}),
                    (()=>{
                        const bindings=equipment.bindings,gyms=[...new Map(bindings.flatMap(b=>b.gyms).map(g=>[g.id,g])).values()];
                        if(gyms.length<2)return null;
                        const assigned=[...new Set(bindings.map(b=>b.review.binding?.gymId??''))],selected=assigned.length===1?assigned[0]:'';
                        const missing=gymId=>bindings.filter(b=>!b.gyms.some(g=>g.id===gymId));
                        return h('div',{className:'wpb-preparation-gym','data-preparation-gym':true},
                            h('label',null,'Training gym',h(UiField,{as:'select',value:selected,'data-preparation-gym-choice':true,disabled:busy,
                                onChange:e=>changePreparationGym(e.target.value)},
                                h('option',{value:'',disabled:true},'Individual equipment choices'),
                                gyms.map(g=>h('option',{key:g.id,value:g.id,disabled:missing(g.id).length>0},g.label+(missing(g.id).length?' · '+missing(g.id).length+' unavailable':''))))),
                            gyms.some(g=>missing(g.id).length>0)&&h('details',{'data-preparation-gym-coverage':true},
                                h(UiSummary,{variant:'disclosure'},'Why some gyms are unavailable'),
                                h('p',{className:'wpb-rewrite-support'},'These exercises have no matching registered equipment at the listed gym. Review their equipment individually; no exercise will be silently replaced.'),
                                gyms.filter(g=>missing(g.id).length>0).map(g=>h('div',{key:g.id,'data-preparation-missing-gym':g.id},
                                    h('strong',null,g.label),h('ul',null,missing(g.id).map(b=>h('li',{key:b.slotId},planExerciseName(v.plan,b.exerciseId))))))),
                            h('p',{className:'wpb-rewrite-support'},'Changing gyms reviews the exact equipment for this workout only. Confirm starting weights again where the equipment changes.'));
                    })()),
                h('h3',{className:'wpb-scheduled-setup-heading'},'Equipment and starting weights'),
                equipment.bindings.some(b=>b.review.manualContext)&&h('div',{'data-unconfigured-gym-setup':true},
                    h('p',null,'No gym setup needed. Enter the actual weight while training.'),
                    h('label',null,'Weight unit',h(UiField,{as:'select',name:'unconfiguredLoadUnit',defaultValue:'lb',disabled:busy},
                        h('option',{value:'lb'},'lb'),h('option',{value:'kg'},'kg')))),
                equipment.bindings.some(b=>b.review.status==='gym_binding_deferred'&&b.review.binding.inventory.unit===null)&&
                    h('label',null,'Unit for unconfigured equipment',h(UiField,{as:'select',name:'manualStockUnit',disabled:busy,defaultValue:''},
                        h('option',{value:''},'Choose actual weight unit'),h('option',{value:'lb'},'lb'),h('option',{value:'kg'},'kg'))),
                equipment.bindings.some(b=>b.review.status==='gym_binding_deferred')&&
                    h('p',null,'Confirm your available weights. Previously logged weights are filled in when the same equipment and exercise slot match. Add lighter weights for warm-ups or additional weights for progression if available.'),
                equipment.bindings.map(b=>{
                const current=b.review.binding,exercise=v.nextSession.session.exercises.find(e=>e.slotId===b.slotId);
                // A logical no-gym binding changes load entry, not plan replacement eligibility.
                // Both binding types use the same read-only alternative review and consent path.
                const alternativeOptions=gymId=>['hypertrophy_isolation','hypertrophy_compound'].includes(exercise?.prescription?.role)&&h('details',{className:'wpb-preparation-alternative-options'},
                    h(UiSummary,{variant:'disclosure'},'Exercise alternatives'),
                    h('p',{className:'wpb-rewrite-support'},'Review a saved-plan replacement for unissued weeks. Opening alternatives resets this workout setup; no workout starts and no plan changes without approval.'),
                    action('Find alternatives',()=>loadAlternatives(v.nextSession.weekId,v.nextSession.session.dayId,b.slotId,gymId,true),busy,'text',{type:'button','data-preparation-alternative':b.slotId,'aria-label':'Find alternatives for '+planExerciseName(v.plan,b.exerciseId)}));
                if(b.review.manualContext)return h('div',{key:b.slotId,className:'wpb-scheduled-setup-exercise','data-start-equipment-slot':b.slotId,'data-start-equipment-status':b.review.status},
                    h('h3',null,planExerciseName(v.plan,b.exerciseId)),h('p',{className:'wpb-rewrite-support'},exercise?.prescription?.loadingMode==='bodyweight'?'Bodyweight only · no added weight':'Weight entered during workout'),
                    // A missing movement at the default gym must not hide a
                    // registered alternative at another gym. Explicit selection
                    // returns to the exact physical binding and stock review.
                    b.gyms.length>0&&h('label',null,'Gym',h(UiField,{as:'select',value:'',disabled:busy,'data-start-equipment-field':'Gym',
                        onChange:e=>changeEquipment(b.slotId,{gymId:e.target.value,equipmentInstanceId:undefined,attachmentId:undefined})},
                        h('option',{value:'',disabled:true},'Use registered equipment instead'),
                        b.gyms.map(g=>h('option',{key:g.id,value:g.id},g.label)))),
                    alternativeOptions(null));
                const gym=b.gyms.find(g=>g.id===(b.request.gymId??current?.gymId));
                const variant=gym?.variants.find(v=>v.id===(b.request.equipmentInstanceId??current?.equipmentInstanceId));
                const selectField=(title,value,choices,onChange)=>h('label',null,title,
                    h(UiField,{as:'select',value:value??'',disabled:busy,'data-start-equipment-field':title,onChange:e=>onChange(e.target.value)},
                        h('option',{value:'',disabled:true},'Choose '+title.toLowerCase()),
                        choices.map(v=>h('option',{key:v.id,value:v.id},v.label))));
                const deferred=b.review.status==='gym_binding_deferred',prior=b.review.previousStock;
                const chooseStartAttachment=attachmentId=>{
                    if(!variant||!gym||attachmentId===current?.attachmentId||!variant.attachments.includes(attachmentId))return;
                    changeEquipment(b.slotId,{gymId:gym.id,equipmentInstanceId:variant.id,attachmentId});
                };
                const chooseStartVariant=equipmentInstanceId=>{
                    if(!gym||equipmentInstanceId===variant?.id)return;
                    const next=gym.variants.find(x=>x.id===equipmentInstanceId);
                    if(!next)return;
                    changeEquipment(b.slotId,{gymId:gym.id,equipmentInstanceId,attachmentId:next.attachments.includes(current?.attachmentId)?current.attachmentId:undefined});
                };
                return h('div',{key:JSON.stringify([b.slotId,current?.gymId,current?.equipmentInstanceId,current?.attachmentId,prior?.workoutId]),
                    className:'wpb-scheduled-setup-exercise','data-start-equipment-slot':b.slotId,'data-start-equipment-status':b.review.status,
                    'data-start-equipment-gym':current?.gymId,'data-start-equipment-instance':current?.equipmentInstanceId,'data-start-equipment-attachment':current?.attachmentId},
                    h('h3',null,planExerciseName(v.plan,b.exerciseId)),
                    alternativeOptions(current?.gymId??null),
                    v.nextSession?.session.exercises.find(e=>e.slotId===b.slotId)?.prescription?.legacyAdvancedProgression&&
                        h('p',{className:'wpb-rewrite-support'},'Saved advanced progression · enter a conservative starting load only if there is no comparable reviewed exposure.'),
                    v.nextSession?.session.exercises.find(e=>e.slotId===b.slotId)?.prescription?.legacyRepRangeException&&
                        h('p',{className:'wpb-rewrite-support'},'Archived rep range differs from the preferred catalog range. Review the exact target before starting.'),
                    deferred&&b.gyms.length===1?h('p',null,gym?.label):selectField('Gym',gym?.id,b.gyms,gymId=>{
                        changeEquipment(b.slotId,{gymId,equipmentInstanceId:undefined,attachmentId:undefined});
                    }),
                    gym&&h(RegisteredAngleChoices,{variants:gym.variants,value:variant?.id,disabled:busy,onChange:chooseStartVariant,context:'start'}),
                    gym&&(deferred&&gym.variants.length===1?h('p',null,equipmentSetupLabel(variant)):h('label',null,'Machine or equipment',
                        h(UiField,{as:'select',value:variant?.id??'',disabled:busy,'data-start-equipment-field':'Machine or equipment',onChange:e=>chooseStartVariant(e.target.value)},
                            h('option',{value:'',disabled:true},'Choose machine or equipment'),groupedSetupOptions(gym.variants,variant?.id,'Selected')))),
                    variant&&h(AttachmentChoices,{ids:variant.attachments,value:current?.attachmentId,disabled:busy,onChange:chooseStartAttachment,context:'start'}),
                    variant&&(!deferred||variant.attachments.length>1)&&selectField('Attachment',current?.attachmentId,variant.attachments.map(id=>({id,label:attachmentChoiceLabel(id,variant.attachments)})),chooseStartAttachment),
                    variant&&h('p',{'data-start-setup-summary':b.slotId,className:'wpb-rewrite-support'},equipmentSetupLabel(variant)+' · '+attachmentChoiceLabel(current?.attachmentId,variant.attachments)),
                    ['gym_binding_ready','gym_binding_deferred'].includes(b.review.status)?
                        h('div',null,
                            exercise?.prescription?.loadingMode==='bodyweight'&&h('p',{'data-start-bodyweight-stock':b.slotId,className:'wpb-rewrite-support'},
                                'Bodyweight only · 0 added '+(current.inventory.unit??'weight')+'. This is not your body mass.'),
                            bodyweightBandsMovementMode(EXERCISES.find(e=>e.id===b.exerciseId))==='external_load'&&
                                h('p',{'data-start-band-stock':b.slotId,className:'wpb-rewrite-support'},'Band load is nominal resistance, not constant force. Use the same secure anchor, band and setup when comparing progress.'),
                            current.inventory.kind==='exact'&&current.inventory.loads.length===1&&current.inventory.loads[0]>0&&h('p',{'data-start-fixed-stock':b.slotId,className:'wpb-rewrite-support'},
                                'Registered fixed weight: '+current.inventory.loads[0]+' '+current.inventory.unit+'. No lighter or heavier weight is registered for this equipment. Review whether this load is appropriate for this movement.'),
                            b.review.status==='gym_binding_deferred'&&h('div',{'data-deferred-stock-review':b.slotId},
                                prior&&h('p',{'data-previous-stock-suggestion':b.slotId},'Last logged: '+prior.inventory.loads.join(', ')+' '+prior.inventory.unit+' · confirm still available'),
                                h('details',null,h(UiSummary,{variant:'disclosure'},'Other available weights / unit'),
                                    current.inventory.unit===null&&h('label',null,'Unit override',h(UiField,{as:'select',name:JSON.stringify(['manual-stock-unit',b.slotId]),disabled:busy,defaultValue:prior?.inventory.unit??''},
                                        h('option',{value:''},'Use session unit'),h('option',{value:'lb'},'lb'),h('option',{value:'kg'},'kg'))),
                                    h('label',null,'Other available weights (comma separated)',h(UiField,{name:JSON.stringify(['manual-stock-loads',b.slotId]),disabled:busy,defaultValue:prior?.inventory.loads.join(', ')??'',placeholder:'Optional, include lighter warm-up loads'})))),
                            exercise?.prescription?.strengthScheme?h('div',{'data-initial-top-set-calibration':b.slotId},
                                h('p',null,'Starting load is optional for eligible first strength exposures. Leave it blank to enter your actual top set during training, or enter a conservative starting load. Verified history is used when available. Other strength protocols may require a reviewed basis.'),
                                h('input',{type:'hidden',name:JSON.stringify(['initial-top-set',b.slotId]),value:'yes'}),
                                h('label',null,'Initial top-set load (optional) · '+(current.inventory.unit??'selected unit')+'',h(UiField,{key:JSON.stringify([current,'initial-top-set']),name:b.slotId,type:'number',min:.01,step:'0.01',disabled:busy,defaultValue:''}))):
                                h('label',null,(b.review.status==='gym_binding_deferred'?'Actual available starting load':'Starting weight (optional)')+' ('+(current.inventory.unit??'selected unit')+')',
                                h(UiField,{key:JSON.stringify([current,archivedLoads[b.slotId]?.fingerprint??null]),name:b.slotId,type:'number',
                                    min:0,step:'0.01',disabled:busy,defaultValue:archivedLoads[b.slotId]?.load??prior?.startingLoad??''})),
                            requiresManualPrescriptionReview(exercise?.prescription)&&h(ManualTargetFields,{key:JSON.stringify([b.slotId,current.inventory,exercise.prescription]),exercise,unit:current.inventory.unit??'selected unit',busy}),
                            screen.hasArchivedLoadReference&&!exercise?.prescription?.strengthScheme&&action('Review archived starting load',event=>reviewArchived(b,event),busy),
                            archivedReview?.proposal.slotId===b.slotId&&h('div',{'data-archived-load-review':true},
                                h('p',null,'Recorded comparable load: '+archivedReview.proposal.binding.calibrationLoad+' '+archivedReview.proposal.binding.inventory.unit),
                                h('p',null,'Same registered equipment. This uses recorded performance only as an explicit starting calibration, not new history or an automatic increase.'),
                                action('Use reviewed starting load',acceptArchived,busy,'primary'),
                                action('Keep manual calibration',()=>setArchivedReview(null),busy))):
                        h('p',{role:'status'},label(b.review.reason)));
            }),

                startLoadIssue&&h('div',{className:'wpb-scheduled-setup-problem'},h('h3',null,'Check your starting weight'),h('p',{ref:startLoadIssueRef,role:'status',tabIndex:-1,'data-start-load-issue':true},startLoadIssue)),
                action('Review prescribed sets',undefined,busy||equipment.bindings.some(b=>!['gym_binding_ready','gym_binding_deferred'].includes(b.review.status)),
                    'primary',{type:'submit'}),
                action('Cancel setup',cancelScheduledPreparation,busy,'text',{type:'button'})))),
        currentPreview&&page==='Home'&&!active&&h(UiCard,{as:'section',className:'wpb-rewrite-card','aria-label':'Confirm workout'},h(UiReviewBody,{'data-scheduled-start-review':true,ref:scheduledReviewAnchor,tabIndex:-1,role:'region','aria-label':'Confirm workout'},
            h('div',{className:'wpb-scheduled-review-overview','data-scheduled-review-overview':true},
                h('h3',null,sessionName(v.nextSession?.session)),
                h('p',null,(()=>{const sets=preview.rows.filter(r=>r.kind==='working'&&r.omissionReason!=='TIME_LIMIT').length,exercises=preview.issuance.exercises.length;return sets+' working '+(sets===1?'set':'sets')+' · '+exercises+' '+(exercises===1?'exercise':'exercises');})()),
                h('p',{className:'wpb-rewrite-support'},'Check the targets before starting. Nothing is logged yet.')),
            preview.issuance.shortSession&&h('div',{'data-short-session-review':true},
                h('h3',null,preview.issuance.shortSession.maximumMinutes+' minute session'),
                h('p',null,'Estimated duration: '+Math.ceil(preview.issuance.shortSession.estimatedSeconds/60)+' minutes; '+preview.issuance.shortSession.omittedSets+' working sets omitted.'),
                preview.issuance.shortSession.pairSavedSeconds>0&&h('p',null,'Includes reviewed superset timing; both paired exercises retain every working set.'),
                h('ul',null,preview.issuance.shortSession.selections.map(s=>h('li',{key:s.slotId},
                    (preview.issuance.exercises.find(e=>e.identity.slotId===s.slotId)?.customCatalog?.entry.name??
                    exerciseName(preview.issuance.exercises.find(e=>e.identity.slotId===s.slotId)?.identity.exerciseId??s.slotId))+
                    ' · '+s.selectedSets+' / '+s.plannedSets+' sets · '+label(s.reason))))),
            preview.issuance.exercises.filter(e=>e.legacyAdvancedIssuance).map(e=>h(LegacyAdvancedReviewNotice,{key:'advanced:'+e.identity.slotId,exercise:e})),
            h(ScheduledReviewSetList,{key:preview.request.workoutId,preview,scheduledSession:v.nextSession.session,busy}),
            h('section',{className:'wpb-scheduled-review-explanations','data-scheduled-review-explanations':true,'aria-label':'Target explanations'},
                h('h3',null,'Why these targets?'),
                preview.issuance.exercises.map(e=>h(PrescriptionExplanation,{key:e.identity.slotId,exercise:e,showExerciseName:true,
                    review:preview.reviews?.find(r=>r.slotId===e.identity.slotId),rows:preview.rows.filter(r=>r.identity.slotId===e.identity.slotId)}))),
            preview.issuance.readiness?h(ReadinessStartConsent,{key:preview.request.workoutId,preview,plan:v.plan,busy,onStart:consent=>run(()=>session.acceptStart(consent),result=>{
                setPreview(null);setEquipment(null);setArchivedReview(null);setArchivedLoads({});if(result.status==='training_ready'){setWorkoutCompletion(null);setPage('Workout');}
            })}):preview.waveRestorationReviews?.length?h(WaveRestorationConsent,{key:preview.request.workoutId,preview,plan:v.plan,busy,onStart:consent=>run(()=>session.acceptStart(consent),result=>{
                setPreview(null);setEquipment(null);setArchivedReview(null);setArchivedLoads({});if(result.status==='training_ready'){setWorkoutCompletion(null);setPage('Workout');}
            })}):preview.request.peakEvent?h(PeakStartConsent,{key:preview.request.workoutId,preview,plan:v.plan,busy,onStart:consent=>run(()=>session.acceptStart(consent),result=>{
                setPreview(null);setEquipment(null);setArchivedReview(null);setArchivedLoads({});if(result.status==='training_ready'){setWorkoutCompletion(null);setPage('Workout');}
            })}):
            action('Start reviewed workout',()=>run(()=>session.acceptStart(),result=>{
                setPreview(null);setEquipment(null);setArchivedReview(null);setArchivedLoads({});if(result.status==='training_ready'){setWorkoutCompletion(null);setPage('Workout');}
            }),busy,'primary'),
            action('Cancel workout review',cancelScheduledReview,busy,'text'))),
        page==='Recovery'&&(injuries&&injuries.workspaceRevision===screen?.workspaceRevision?
            h(InjuryDashboard,{key:injuries.workspaceRevision,dashboard:injuries,busy,onReview:reviewInjuryChange,
                review:injuryChange?.proposal.request.expectedWorkspaceRevision===screen?.workspaceRevision?injuryChange:null,
                adjustment:injuryAdjustment?.proposal.workspaceRevision===screen?.workspaceRevision?injuryAdjustment:null,
                onAccept:acceptInjuryChange,onCancel:()=>setInjuryChange(null),onAdjust:reviewInjuryAdjustment,
                onApply:acceptInjuryAdjustment,onCancelAdjustment:()=>setInjuryAdjustment(null)}):
            h('div',null,h('p',null,'Recovery has not been loaded.'),action('Load recovery journal',loadInjuries,busy||!screen))),
        page==='Gyms'&&(gymDashboard&&gymDashboard.workspaceRevision===screen?.workspaceRevision?
            h(GymDashboard,{key:gymDashboard.registry.revision,dashboard:gymDashboard,busy,onReview:reviewGymChange,
                review:gymChange?.proposal.workspaceRevision===screen?.workspaceRevision?gymChange:null,
                onAccept:acceptGymChange,onCancel:()=>setGymChange(null),onPlate:calculatePlate,plate}):
            h('div',null,h('p',null,'Gyms have not been loaded.'),action('Load gyms',loadGyms,busy||!screen))),
        page==='Settings'&&!settingsPanel&&h(SettingsDirectory,{busy,query:settingsQuery,setQuery:setSettingsQuery,onSelect:key=>openSettingsSection(key,true)}),
        settingsPanel==='preferences'&&section('Training preferences',h('div',{'data-rewrite-training-preferences':true},
            v?.plan?h('div',null,
                h('h3',null,name??'Current training plan'),
                h(CoachPreferenceSummary,{plan:v.plan,coaching:false}),
                action('Manage program',()=>changePage('Program'),busy,'primary'),
                v.mode?.coaching&&action('Open coaching workspace',()=>changePage('Coach'),busy,'tonal')):
                h('div',null,h('p',null,'Create or select a training plan to see its saved preferences.'),
                    action('Open programs',()=>changePage('Program'),busy,'tonal')))),
        settingsPanel==='workout'&&section('During a workout',h('div',{'data-rewrite-workout-preferences':true},
            h('div',{className:'wpb-m3-device-setting'},
                h('div',null,h('strong',null,'Keep screen on'),h('p',null,wakeSupported?'While the workout is visible. Your device may still release the lock.':'Unavailable in this browser.')),
                h('button',{type:'button',role:'switch',className:'hit wpb-settings-switch','aria-label':'Keep screen on during workouts','aria-checked':wakeSupported&&keepAwake,disabled:!wakeSupported||busy,
                    'data-rewrite-keep-awake':true,onClick:toggleKeepAwake},
                    h('span',{className:'wpb-settings-switch-track','aria-hidden':true},h('span',{className:'wpb-settings-switch-thumb'})))),
            h('h3',null,'Rest alerts'),
            typeof globalThis.navigator?.vibrate==='function'?
                h('label',null,h(UiField,{type:'checkbox',checked:restVibration,disabled:busy,'data-settings-rest-vibration':true,onChange:e=>changeRestVibration(e.target.checked)}),'Vibrate when rest ends'):
                h('p',null,'This browser does not expose vibration support.'),
            h('p',{className:'wpb-rewrite-support'},'Vibration is opt-in and saved on this device only. Alerts are checked while the workout is visible; a closed or suspended browser cannot guarantee delivery.'),
            v?.plan&&h('dl',{className:'wpb-rewrite-review-metrics'},
                ...[['Warm-ups','includeWarmups'],['Live target review','liveAdjustmentEnabled'],['Adaptive rest review','adaptiveRestEnabled']].map(([title,key])=>
                    h('div',{key},h('dt',null,title),h('dd',null,typeof v.plan.preferences?.[key]==='boolean'?(v.plan.preferences[key]?'Enabled':'Disabled'):'Not recorded')))),
            v?.plan&&!v.plan.customCatalogSnapshots&&h(WorkoutReviewPreferences,{key:v.plan.id+':'+v.plan.revision,plan:v.plan,busy:busy||!!active||!!visibleSettings,onReview:reviewSettings}),
            v?.plan&&h(ReadinessModePreferences,{key:v.plan.id+':'+v.plan.revision,plan:v.plan,busy:busy||!!active||!!visibleSettings,onReview:reviewSettings,onInvalidate:()=>{session.invalidatePlanSettingsReview?.();setSettingsReview(null);}}),
            h('p',null,'Warm-up changes require a separate timing and prescription review. Issued workouts remain protected.'),
            active&&action('Return to workout',()=>changePage('Workout'),busy,'primary'))),
        settingsPanel==='reminders'&&section('Training reminders',h(TrainingCalendarExport,{key:screen?.workspaceRevision+':'+(v?.plan?.id??''),view:v,revision:screen?.workspaceRevision,busy,onSchedule:()=>changePage('Program')})),
        settingsPanel==='engine'&&section('Training engine',h('div',{'data-rewrite-engine-management':true},
            h('div',{className:'wpb-rewrite-setting-summary'},h('strong',null,'Rewritten engine active'),h('span',null,v?.plan?.policyVersion??'rewrite-v1')),
            h('p',{className:'wpb-rewrite-support'},'Your current training workspace is using the rewritten engine. No engine upgrade is required to use this workspace.'),
            h('p',null,'Experimental engine: no separately verified candidate available.'),
            h('p',{className:'wpb-rewrite-support'},'Engine previews and switching will appear here only when a compatible, verified engine package is available. Your existing training data stays protected.'))),
        settingsPanel==='appearance'&&h(AppearanceSettings,{onThemeChange:setFrameTheme}),
        settingsPanel==='about'&&section('About Pursuit Iron',h('div',{'data-rewrite-about':true},
            h('p',null,'Pursuit Iron · Strength and hypertrophy training'),
            h('dl',{className:'wpb-rewrite-review-metrics'},
                h('div',null,h('dt',null,'Training authority'),h('dd',null,screen?'Rewritten engine':'Workspace loading')),
                h('div',null,h('dt',null,'Policy version'),h('dd',null,v?.plan?.policyVersion??'No selected plan')),
                h('div',null,h('dt',null,'Saved training plans'),h('dd',null,screen?.library?.length??'Not loaded')),
                h('div',null,h('dt',null,'Workspace revision'),h('dd',null,screen?.workspaceRevision??'Not loaded'))),
            action('Backup and restore',()=>changePage('Data','directory'),busy,'tonal'),
            h(LocalDiagnostics,{screen,busy}),
            h(EngineMethodology,{busy}),
            h(ReleaseInformation,{busy}))),
        ['Profile','Body'].includes(page)&&(profile&&profile.workspaceRevision===screen?.workspaceRevision?
            h(ProfileDashboard,{dashboard:profile,busy,bodyOnly:page==='Body',onReview:reviewProfileChange,
                review:profileChange?.proposal.request.expectedWorkspaceRevision===screen?.workspaceRevision?profileChange:null,
                onAccept:acceptProfileChange,onCancel:()=>setProfileChange(null),onUnit:loadProfile}):
            h('div',null,h('p',null,'Profile has not been loaded.'),action('Load profile',()=>loadProfile(),busy||!screen))),
        page==='Strength'&&(strength&&strength.workspaceRevision===screen?.workspaceRevision?
            h(StrengthDashboard,{dashboard:strength,busy,onReview:loadStrength}):
            h('div',null,h('p',null,'Strength has not been loaded.'),action('Load strength dashboard',()=>loadStrength(),busy||!screen))),
        ['Progress','Lifts'].includes(page)&&(dashboard&&dashboard.workspaceRevision===screen?.workspaceRevision?
            (page==='Progress'&&dashboard.historyCoverage.scope==='available_replay_history'&&dashboard.historyCoverage.replayedWorkouts===0?
                h('div',{'data-performance-dashboard':true},h(OriginalProgressEmpty,{palette:THEMES[frameTheme].palette,
                    description:active?'Return to Today and resume your workout. Your completed sets will appear here.':
                        next?'View your next workout on Today to start building your training history.':'Create or select a plan from Today to start building your training history.'},
                    action(active?'Return to Today':next?'View next workout':'Go to Today',()=>changePage('Home'),busy,'primary',{'data-progress-empty-action':true}))):
                h(PerformancePanel,{dashboard,busy,onScope:loadDashboard,onSourceWorkout:openPerformanceSource,onScopeHistory:openPerformanceHistory,showOverview:page==='Progress',onVolume:()=>changePage('Volume'),onStrength:()=>changePage('Strength'),onOverviewScope:openOverviewScope,onOverviewDay:openOverviewDay,onOverviewImprovement:openOverviewImprovement,favorites:screen?.exerciseFavorites??[],locked:!!screen?.selectionLocked||!!(profileChange&&profileChange.proposal.request.event.type!=='exercise_favorite'),
                    favoriteReview:profileChange?.proposal.request.event.type==='exercise_favorite'&&profileChange.proposal.request.expectedWorkspaceRevision===screen.workspaceRevision?profileChange:null,
                    onReviewFavorite:(value,previous)=>reviewProfileChange('exercise_favorite',value,previous),onAcceptFavorite:scope=>acceptExerciseGoal(scope,'Exercise favorite updated.'),onCancelFavorite:()=>setProfileChange(null)})):
            h('div',null,h('p',null,'Progress has not been loaded.'),action('Load training progress',()=>loadDashboard(),busy||!screen))),
        page==='Progress'&&(!dashboard||dashboard.workspaceRevision!==screen?.workspaceRevision||
            (dashboard.historyCoverage?.scope==='available_replay_history'&&dashboard.historyCoverage.replayedWorkouts===0)||dashboard.overview?.status!=='ready')&&
            h(UiCard,{className:'wpb-program-create-list','aria-label':'More progress tools'},h(UiListItem,{
                disabled:busy,onClick:()=>changePage('Strength'),'data-rewrite-destination':'Strength',
                leading:h(Trophy,{size:20,'aria-hidden':true}),headline:'Strength standards',trailing:h(ChevronRight,{size:18,'aria-hidden':true})})),
        page==='Volume'&&(dashboard?.workspaceRevision===screen?.workspaceRevision?
            h(OriginalLoggedVolume,{model:dashboard?.loggedVolume,label}):
            action('Load logged volume',()=>loadDashboard(null,true),busy||!screen)),
        page==='Data'&&screen&&!fromProgramShare&&h(ArchivedNoteInventory,{inventory:archivedNoteInventory?.workspaceRevision===screen.workspaceRevision?archivedNoteInventory:null,busy,
            locked:!!profileChange&&profileChange.proposal.request.event.type!=='legacy_note_link',
            review:profileChange?.proposal.request.expectedWorkspaceRevision===screen.workspaceRevision&&profileChange.proposal.request.event.type==='legacy_note_link'?profileChange:null,
            onReview:(value,previous)=>reviewProfileChange('legacy_note_link',value,previous),onAccept:acceptProfileChange,onCancel:()=>setProfileChange(null),
            onLoad:loadArchivedNoteInventory,onOpen:id=>{changePage('Exercises');setExerciseSearchTarget({exerciseId:id});void loadExerciseNotes(id);}}),
        page==='Data'&&screen&&h(ProgramSharePanel,{key:screen.selectedPlanId??'no-plan',session,screen,busy,run,onImported:result=>{
            setUndoRevision(result.workspace.revision);setSettingsReview(null);setComparison(null);setPlanWeek(null);
            setSettingsQuery('');setSettingsFocus(null);settingsReturnFocus.current=null;
            setMessage('Shared program imported.');setPage('Program');
        }}),
        page==='Data'&&screen&&!fromProgramShare&&h(MigrationInventoryPanel,{session,screen,busy,run}),
        page==='Data'&&screen&&!fromProgramShare&&h(WorkspaceBackupPanel,{session,screen,busy,run,onRestored:()=>{
            resetBuilderDraft();setSettingsQuery('');setSettingsFocus(null);settingsReturnFocus.current=null;
            setPreview(null);setEquipment(null);setComparison(null);setPlanWeek(null);setUndoRevision(null);
            setSettingsReview(null);setHistory(null);setHistoryReceiptRepair(null);setPerformanceReturn(null);setDashboard(null);setStrength(null);setProfile(null);
            setGymDashboard(null);setInjuries(null);setWorkoutNotes(null);setAlternatives(null);setExerciseNotes(null);setArchivedNoteInventory(null);setWorkoutSearchIndex(null);
            setMessage('Workspace restored.');setPage('Home');
        }}),
        page==='Alternatives'&&(alternatives&&alternatives.workspaceRevision===screen?.workspaceRevision?
            h(ExerciseAlternativesPanel,{dashboard:alternatives,busy,fromToday:alternativesFromToday,onBack:()=>changePage(alternativesFromToday?'Home':'Plan'),
                onGym:gymId=>loadAlternatives(alternatives.weekId,alternatives.dayId,alternatives.slotId,gymId,alternativesFromToday),
                onReview:reviewAlternative,review:visibleSettings?.proposal.operation==='swap_exercise'?visibleSettings:null,
                onAccept:()=>run(()=>session.acceptPlanSettings({accepted:true,fingerprint:visibleSettings.approvalFingerprint}),result=>{
                    if(['transaction_committed','transaction_already_applied'].includes(result.status)){
                        setSettingsReview(null);setAlternatives(null);setUndoRevision(result.workspace.revision);setComparison(null);setPage(alternativesFromToday?'Home':'Plan');
                    }else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setSettingsReview(null);
                }),onCancel:cancelPlanReview}):
            h('div',null,h('p',null,'Alternative review unavailable.'),action(alternativesFromToday?'Back to Today':'Back to plan',()=>changePage(alternativesFromToday?'Home':'Plan'),busy))),
        page==='Workout equipment'&&(workoutEquipment&&workoutEquipment.workspaceRevision===screen?.workspaceRevision?
            h(WorkoutEquipmentPanel,{dashboard:workoutEquipment,busy,review:workoutEquipmentReview,
                onReview:reviewWorkoutEquipment,onAccept:acceptWorkoutEquipment,onInvalidate:session.invalidateWorkoutEquipmentReview,
                onCancel:()=>{session.invalidateWorkoutEquipmentReview();setWorkoutEquipmentReview(null);},
                onReadHistory:(filter,after)=>run(async()=>({history:await session.readHistory({workspaceRevision:screen.workspaceRevision,limit:1,filter})}),result=>after(result.history)),
                onBack:()=>{session.invalidateWorkoutEquipmentReview();setWorkoutEquipmentReview(null);changePage('Workout');}}):h('p',null,'Equipment review unavailable. Return to workout to reopen.')),
        page==='Notes'&&(workoutNotes&&workoutNotes.workspaceRevision===screen?.workspaceRevision?
            h(WorkoutNotesPanel,{dashboard:workoutNotes,busy,feedbackLocked:!!active,newNoteVersion,
                focusSlot:feedbackTarget?.workoutId===workoutNotes.workoutId?feedbackTarget.slotId:null,
                onScope:exerciseId=>loadWorkoutNotes(workoutNotes.workoutId,exerciseId),
                onSave:saveWorkoutNote,onFeedback:saveWorkoutFeedback,onBack:()=>changePage(workoutNotes.finished?'History':'Workout',null,
                    feedbackTarget?.fromCompletion?workoutNotes.workoutId:null)}):
            h('p',null,'Notes unavailable. Return to the workout or history to reopen.')),
        page==='History'&&performanceReturn&&h('div',{'data-performance-source-return':performanceReturn.workoutId??'','data-performance-return-scope':performanceReturn.scopeId},
            h('p',{className:'wpb-rewrite-support'},performanceReturn.date?'Completed workouts on '+performanceReturn.date+'.':performanceReturn.workoutId?'Source of the selected verified performance, with matching equipment sets highlighted.':'All completed workouts matching the selected physical equipment and unit.'),
            action(performanceReturn.date||performanceReturn.overview?'Return to Progress overview':'Return to selected performance',()=>changePage(performanceReturn.page,null,null,false,performanceReturn.scopeId),busy||!!historyCorrection||historyReceiptRepair?.status==='receipt_repair_review','tonal')),
        page==='History'&&(history?.workspaceRevision===screen?.workspaceRevision&&history?
            h(HistoryPanel,{history,busy,onPage:(offset,archiveOffset,filter,archiveProgramId=history.archive.programId??'')=>loadHistory(offset,archiveOffset,filter,archiveProgramId),onReview:reviewHistoryCorrection,onNotes:openWorkoutNotes,
                review:historyCorrection?.proposal.request.expectedWorkspaceRevision===screen?.workspaceRevision?historyCorrection:null,
                onAccept:acceptHistoryCorrection,onCancel:()=>setHistoryCorrection(null),receiptRepair:historyReceiptRepair?.status==='receipt_repair_not_needed'||historyReceiptRepair?.workspaceRevision===screen.workspaceRevision?historyReceiptRepair:null,
                onCheckReceipts:checkHistoryReceipts,onApplyReceipts:applyHistoryReceipts,onCancelReceipts:cancelHistoryReceipts}):
            h('div',null,h('p',null,'History has not been loaded.'),action('Load training history',()=>loadHistory(),busy||!screen))),
        page==='Workout'&&(!active?h('p',null,'No active workout'):h('div',{className:'wpb-m3-workout-logger','data-compact-chrome':!emptyFreestyle&&!compactChromeOpen?'closed':'open'},
            !emptyFreestyle&&h('div',{className:'wpb-compact-workout-overview','data-compact-workout-overview':true},
                h('div',{className:'wpb-compact-workout-heading'},
                    h('strong',null,railRows[selectedWorkoutIndex]?.name??'Workout'),
                    h('small',null,'Exercise '+(selectedWorkoutIndex+1)+' of '+railRows.length+' · '+(railRows[selectedWorkoutIndex]?.completedSets??0)+'/'+(railRows[selectedWorkoutIndex]?.workingSets??0)+' sets'+(focusGroup?' · '+(focusGroup.kind==='superset'?'Alternating':'Sequential')+' '+(focusGroup.rowIds.indexOf(focusRow?.id)+1)+'/'+focusGroup.rowIds.length:''))),
                h(UiAction,{variant:'icon','data-icon-only':true,'data-compact-notes-open':true,'aria-label':'Exercise and workout notes',title:'Exercise and workout notes',disabled:busy,onClick:()=>openCompactWorkoutNotes(active.workoutId,active.rows.find(r=>r.identity.slotId===selectedWorkoutSlot)?.identity.exerciseId??null)},h(Pencil,{size:20,'aria-hidden':true})),
                (compactPinned.length>0||compactCues.length>0)&&h(UiAction,{variant:'icon','data-icon-only':true,'data-compact-setup-toggle':true,'aria-expanded':compactSetupOpen,'aria-label':compactSetupOpen?'Collapse pinned setup':'Expand pinned setup',title:'Pinned setup',disabled:busy,onClick:()=>setCompactSetupScope(compactSetupOpen?null:compactSetupKey)},h(Pin,{size:20,'aria-hidden':true})),
                action(compactChromeOpen?'Less':'Details',()=>setCompactChromeOpen(v=>!v),busy,'text',{'data-compact-chrome-toggle':true,'aria-expanded':compactChromeOpen,'aria-label':compactChromeOpen?'Collapse workout details':'Expand workout details'})),
            compactSetupOpen&&(compactPinned.length>0||compactCues.length>0)&&h('section',{className:'wpb-compact-setup-panel','data-compact-setup-panel':true,'aria-label':'Pinned setup and exercise notes'},
                h('strong',null,'Pinned setup'),
                compactCues.length>0&&h('dl',null,compactCues.map(f=>h('div',{key:f.key},h('dt',null,f.key),h('dd',null,f.value)))),
                compactPinned.map(n=>h('p',{key:n.id,'data-compact-pinned-note':n.id},n.text)),
                action('Edit notes',()=>{setCompactSetupScope(null);openCompactWorkoutNotes(active.workoutId,compactExerciseId);},busy,'text',{type:'button'})),
            freestyleActive&&h('p',{'data-freestyle-active':true,className:'wpb-rewrite-support'},'Freestyle · unscheduled workout'),
            h('div',{className:'wpb-rewrite-workout-progress'},
                h('div',{className:'wpb-m3-workout-summary-line'},
                    h('strong',null,completedWorking+' / '+workingRows.length+' sets · '),
                    emptyFreestyle?h('span',null,'No exercises yet'):focusMode?h('span',{className:'wpb-m3-workout-exercise-position'},'Exercise '+(selectedWorkoutIndex+1)+' of '+railRows.length):
                        h(LiveExerciseOrder,{key:'order:'+active.workoutId,active,railRows,busy,selectedIndex:selectedWorkoutIndex,onSelect:chooseWorkoutExercise,
                            onPair:slotId=>setPairTool({workoutId:active.workoutId,slotId}),
                            onApply:exerciseOrder=>run(()=>session.event({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,type:'reorder_live_exercises',exerciseOrder}))}),
                    h('p',null,omittedWorking?omittedWorking+' skipped or omitted':remainingWorking+' remaining')),
                h('progress',{value:workingRows.length-remainingWorking,max:Math.max(1,workingRows.length),'aria-label':'Working sets resolved, including omissions'})),
            !emptyFreestyle&&h(WorkoutExerciseRail,{data:railRows,exIdx:selectedWorkoutIndex,disabled:busy,onSelect:chooseWorkoutExercise}),
            h('div',{'data-workout-display-controls':true,className:'wpb-rewrite-workout-display','data-workout-focus':focusMode?'focused':'all'},
                focusMode&&focusRow&&h('p',null,'Focused on '+label(focusRow.identity.exerciseId)+' · '+active.rows.filter(r=>r.status==='pending').length+' pending rows'),
                focusGroup&&h('p',{'data-execution-group-progress':true},label(focusGroup.kind)+' · '+(focusGroup.rowIds.indexOf(focusRow.id)+1)+' of '+focusGroup.rowIds.length+' · Next: '+(EXERCISES.find(e=>e.id===focusRow.identity.exerciseId)?.name??label(focusRow.identity.exerciseId))+' · Set '+focusRow.position),
                showLast&&h('p',null,'Previous actuals are display-only. Logging fields still use the issued target. Archived records are not replayed as actuals.')),
            workoutView.pinnedNotes?.status==='training_note_unresolved'&&h('p',null,'Pinned notes unavailable; workout prescriptions are unchanged.'),
            h('div',{className:'wpb-workout-scroll wpb-rewrite-workout-canvas'},
                emptyFreestyle&&h('div',{'data-empty-freestyle-active':true,className:'wpb-rewrite-card'},
                    h('h2',null,'Your workout is ready'),h('p',null,'Your clock is running. Add your first exercise and choose the sets and weights as you train. Nothing has been logged yet.'),
                    action('Discard empty workout',()=>setEmptyDiscard(active.workoutId),busy,'text',{'data-empty-freestyle-discard':true})),
                !emptyFreestyle&&!focusMode&&h(OriginalWorkoutLineup,{data:railRows,exIdx:selectedWorkoutIndex,doneSets:completedWorking,totalSets:workingRows.length,onSelect:chooseWorkoutExercise,disabled:busy}),
                h('div',{className:'wpb-rewrite-workout-rows','data-selected-workout-slot':selectedWorkoutSlot},visibleRows.map((row,index)=>{
                const id=row.identity.exerciseId;
                const previous=row.kind==='working'?active.rows.find(r=>r.kind==='working'&&r.status==='performed'&&
                    r.position===row.position-1&&r.identity.slotId===row.identity.slotId&&
                    r.identity.gymId===row.identity.gymId&&r.identity.equipmentInstanceId===row.identity.equipmentInstanceId&&
                    r.identity.attachmentId===row.identity.attachmentId&&r.target.unit===row.target.unit):null;
                const issued=workoutExerciseBySlot(active,row.identity.slotId);
                const firstSlot=visibleRows.find(r=>r.identity.slotId===row.identity.slotId)?.id===row.id;
                const notes=firstSlot?(workoutView.pinnedNotes?.notes??[]).filter(n=>n.scope.exerciseId===id):[];
                const setupCues=firstSlot?(screen.exerciseSetups??[]).find(s=>s.exerciseId===id)?.fields??[]:[];
                const pendingWorking=active.rows.find(r=>r.kind==='working'&&r.status==='pending'&&r.identity.slotId===row.identity.slotId);
                const warmupContext=firstSlot?manualWarmupContext(active,row.identity.slotId):null;
                const warmupStock=workoutView.actualEntryStock?.bySlotId?.[row.identity.slotId];
                const slotRows=active.rows.filter(r=>r.identity.slotId===row.identity.slotId);
                const finalSlotRow=slotRows.at(-1)?.id===row.id;
                const supplemental=slotRows.find(r=>r.manualSupplementalSet===true);
                const held=hasManualAmplifierHold(active,row.identity.slotId);
                const heldWork=held&&row.kind==='working';
                const canReviewSupplemental=!held&&!!issued&&['hypertrophy_isolation','hypertrophy_compound'].includes(issued.role)&&!issued.livePolicy&&!issued.technique&&!issued.amplifierHold&&!issued.amplifierReentry&&!issued.manualEffort&&!issued.strengthScheme&&!issued.percentageProtocol&&!issued.legacyPercentage&&!issued.legacyAdvancedIssuance&&(freestyleActive||!issued.liveAddition)&&!active.executionGroups?.length&&!active.issuance.shortSession&&!active.issuance.temporarySession&&!active.issuance.interruptionReturn&&!active.rows.some(r=>r.kind==='extension'||r.manualSupplementalSet&&(!freestyleActive||r.identity.slotId===row.identity.slotId))&&slotRows.filter(r=>r.kind==='working').every(r=>r.status==='performed'&&r.target.owner===(freestyleActive?'manual':'prescription')&&!r.actual?.pain&&!r.actual?.interrupted&&!r.actual?.nonComparable&&!r.actual?.techniqueBreakdown)&&!!warmupStock?.loads?.length;
                const pairAvailable=firstSlot&&!focusMode&&hasLivePairOption(active,row.identity.slotId,EXERCISES);
                const finalWork=slotRows.filter(r=>r.kind==='working').at(-1);
                const amplifierEligible=canReviewSupplemental&&!!finalWork&&finalWork.status==='performed'&&finalWork.actual?.rir!=null&&finalWork.actual.rir<=2&&active.timer?.sourceRowId===finalWork.id&&active.timer.startedAt===finalWork.completedAt&&!active.timer.control;
                const straightOnly=!held&&!!finalWork&&workoutView.straightReviewSlot===row.identity.slotId;
                const remaining=(amplifierEligible||straightOnly)&&exactClock?finalWork.completedAt+30000-exactClock.logicalNow:null;
                const canReviewAmplifier=amplifierEligible&&remaining!==null&&remaining>=0;
                // Normal mode keeps other exact row drafts mounted but hidden from
                // layout, keyboard and accessibility. Only the selected exercise is visible,
                // as in production WorkoutSession. The engine still owns all issued rows.
                return h('div',{key:row.id,'data-workout-slot':row.identity.slotId,hidden:row.identity.slotId!==selectedWorkoutSlot,className:'wpb-rewrite-logger-item'},
                    firstSlot&&h(WorkoutExerciseHeading,{name:issued?.customCatalog?.entry.name??exerciseName(id),issued,active,slotId:row.identity.slotId,busy,equipmentLabels:screen?.activeEquipmentLabels,setupCues:screen?.exerciseSetups?.find(x=>x.exerciseId===id)?.fields??[],
                        onHistory:()=>openInlineWorkoutHistory(row),
                        onEquipment:!freestyleActive&&pendingWorking&&!issued?.liveAddition?()=>openWorkoutEquipment(row.identity.slotId):null,
                        onRoster:rosterChange=>run(()=>session.event({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,type:'edit_live_roster',rosterChange}))}),
                    firstSlot&&h(WorkoutExerciseContext,{exerciseId:id,issued,rows:active.rows.filter(r=>r.identity.slotId===row.identity.slotId)}),
                    firstSlot&&h(OriginalWorkoutTools,{disabled:busy,labeled:true,tools:[
                        {k:'warm',label:'Warm-up',icon:Flame,active:active.rows.some(r=>r.identity.slotId===row.identity.slotId&&r.kind==='warmup'),disabled:!warmupContext||!warmupStock?.loads?.length,unavailableReason:'Only unstarted ordinary exercises with verified stock support added warm-ups',on:()=>setWarmupEditor({workoutId:active.workoutId,slotId:row.identity.slotId})},
                        {k:'pin',label:notes.length?'Edit pinned note':'Exercise notes',shortLabel:'Notes',icon:Pin,hasNote:notes.length>0,on:()=>openWorkoutNotes(active.workoutId,id)},
                        {k:'session-note',label:'Session note',shortLabel:'Session note',icon:Pencil,on:()=>openWorkoutNotes(active.workoutId)},
                        {k:'pain',label:'Pain check',icon:Activity,on:()=>changePage('Recovery')},
                        {k:'ss',label:freestyleActive?'Pairs':'Superset',icon:Layers,active:!!active.executionGroups?.some(g=>g.kind==='superset'&&g.optionIds?.includes(row.identity.slotId)),disabled:!pairAvailable,unavailableReason:pairAvailable?undefined:'No eligible live pair change for this exercise; planned pairs remain protected',on:()=>setPairTool({workoutId:active.workoutId,slotId:row.identity.slotId})},
                        {k:'equipment',label:'Switch equipment',shortLabel:'Equipment',icon:Dumbbell,hidden:freestyleActive||!pendingWorking||issued?.liveAddition===true,on:()=>openWorkoutEquipment(row.identity.slotId)},
                        {k:'progression',label:'Review workout coaching',shortLabel:'Coaching',icon:TrendingUp,hidden:!issued?.livePolicy||!pendingWorking,on:()=>loadWorkoutAdvice(row.identity.slotId)},
                        {k:'plates',label:'Plates',icon:Dumbbell,hidden:!pendingWorking||!(EXERCISES.find(e=>e.id===id)?.equipment??[]).some(v=>['barbell','smith'].includes(v)),on:()=>openCalculator('plates',pendingWorking)}
                    ]}),
                    firstSlot&&workoutHistory?.workoutId===active.workoutId&&workoutHistory.slotId===row.identity.slotId&&workoutHistory.revision===screen.workspaceRevision&&
                        h(InlineWorkoutHistory,{entry:workoutHistory,busy,onClose:()=>setWorkoutHistory(null),onPage:offset=>openInlineWorkoutHistory(row,offset)}),
                    firstSlot&&warmupContext&&warmupEditor?.workoutId===active.workoutId&&warmupEditor.slotId===row.identity.slotId&&
                        h(ManualWarmupPanel,{context:warmupContext,stock:warmupStock,busy,onChange:editManualWarmup,onClose:()=>setWarmupEditor(null)}),
                    firstSlot&&setupCues.length>0&&h('details',{'data-workout-setup-cues':id},h('summary',null,'Saved setup cues'),h('p',{className:'wpb-rewrite-support'},'Exercise reminders only; verify the actual equipment.'),h('dl',null,setupCues.map(f=>h('div',{key:f.key},h('dt',null,f.key),h('dd',null,f.value))))),
                    firstSlot&&notes.length>0&&h('details',{'data-workout-exercise-notes':id,className:'wpb-workout-pinned-notes'},
                        h('summary',null,'Pinned notes ('+notes.length+')'),
                        notes.map(n=>h(UiCard,{key:n.id,className:'wpb-rewrite-card'},
                            h('p',null,'Pinned · '+label(id)),h('p',null,n.text)))),
                    firstSlot&&issued?.liveAddition===true&&h('p',{'data-live-added-exercise':true},freestyleActive?'Added to Freestyle · manual targets':'Added for this workout · manual targets; original program unchanged.'),
                    firstSlot&&issued&&!issued.liveAddition&&!freestyleActive&&h(PrescriptionExplanation,{className:'wpb-rewrite-logger-guidance',exercise:issued,rows:active.rows.filter(r=>r.identity.slotId===row.identity.slotId)}),
                    firstSlot&&issued?.technique&&h('p',null,label(issued.technique.protocol.type)+' is optional after eligible final working set. Uses actual final working load.'),
                    firstSlot&&issued?.amplifierHold&&h('p',null,'Amplifier held: '+label(issued.amplifierHold.reason)),
                    firstSlot&&issued?.amplifierReentry&&h('p',null,'Amplifier reentry after verified tolerated straight-set exposures.'),
                    firstSlot&&workoutAdvice?.slotId===row.identity.slotId&&workoutAdvice.workspaceRevision===screen.workspaceRevision&&
                        workoutAdvice.workoutRevision===active.revision&&h(WorkoutAdvicePanel,{review:workoutAdvice,active,busy,onAccept:acceptWorkoutAdvice,onClose:()=>{session.invalidateWorkoutAdvice();setWorkoutAdvice(null);}}),
                    firstSlot&&['accept_live_advice','accept_rest_advice'].includes(active.events.at(-1)?.type)&&active.rows.some(r=>r.id===active.events.at(-1).rowId&&r.identity.slotId===row.identity.slotId&&r.status==='pending')&&
                        h('div',{'data-tuning-applied':true,'data-tuning-kind':active.events.at(-1).type==='accept_rest_advice'?'rest':'target'},h('p',{className:'wpb-rewrite-support'},active.events.at(-1).type==='accept_rest_advice'?'Suggested rest applied.':'Suggested target applied for this workout.'),
                            action(active.events.at(-1).type==='accept_rest_advice'?'Undo suggested rest':'Undo suggested target',()=>run(()=>session.undoWorkoutAdvice({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,sourceEventId:active.events.at(-1).id,accepted:true})),busy,'text',{'data-tuning-undo':true})),
                    firstSlot&&h(OriginalSetHeader,{expressive:true,targetMode:showLast?'last':'target',onToggle:()=>setShowLast(v=>!v),unit:row.target.unit,disabled:busy}),
                    h(WorkoutRow,{row,bestSet:bestWorkoutSets[row.id],effort:workoutView.draftEffort?.[row.id],effortFrame:{workspaceRevision:screen.workspaceRevision,workoutId:active.workoutId,workoutRevision:active.revision},busy,onEvent:event,onEditTarget:editWorkoutTarget,targetEditable:!row.manualSupplementalSet&&ordinaryPendingTargetEditable(active,row),activeRow:row.id===focusRow?.id,previous,showLast,palette:THEMES[frameTheme].palette,
                        baseActual:row.kind==='extension'?active.rows.find(r=>r.id===row.baseRowId&&r.status==='performed')?.actual:null,
                        groupBlocked:row.status==='pending'&&row.kind!=='extension'&&!groupAllowsResolve(active,row),
                        extensionBlocked:row.status==='pending'&&!!pendingExtension&&row.id!==pendingExtension.id,
                        editBlocked:heldWork||row.kind!=='extension'&&active.rows.some(r=>(r.kind==='extension'||r.manualSupplementalSet&&!row.manualSupplementalSet)&&r.identity.slotId===row.identity.slotId),
                        undoBlocked:heldWork||!groupAllowsUndo(active,row)||row.omissionReason==='TIME_LIMIT'||!!row.manualRosterOmission||!row.manualSupplementalSet&&!!supplemental||active.rows.some(r=>r.baseRowId===row.id&&(r.status!=='pending'||r.manualAmplifier===true)||row.kind==='working'&&r.kind==='extension'&&r.identity.slotId===row.identity.slotId&&r.baseRowId!==row.id),
                        last:workoutView.previousActuals?.byRowId?.[row.id]??null,
                        lastLimited:workoutView.previousActuals?.limited===true,actualStock:workoutView.actualEntryStock?.bySlotId?.[row.identity.slotId],
                        onPlate:(workoutView.actualEntryStock?.bySlotId?.[row.identity.slotId]?.plateInventory||(EXERCISES.find(e=>e.id===id)?.equipment??[]).some(v=>['barbell','smith'].includes(v)))?
                            (row,load)=>openCalculator('plates',row,load):null}),
                    finalSlotRow&&held&&h('p',{'data-straight-sets-recorded':row.identity.slotId,className:'wpb-straight-report'},
                        'Straight sets recorded and locked. You can report fatigue and discomfort after finishing.'),
                    !focusMode&&finalSlotRow&&straightOnly&&remaining!==null&&remaining>=0&&
                        action('Review straight sets',()=>openManualAmplifier(row.identity.slotId,'drop_set',true),busy,'tonal',{'data-review-straight-sets':row.identity.slotId}),
                    !focusMode&&finalSlotRow&&!held&&h('div',{className:'wpb-m3-supplemental-actions','data-supplemental-slot':row.identity.slotId},
                        supplemental?.status==='pending'?action('Remove added set',()=>removeSupplementalSet(supplemental.id),busy,'text',{'data-remove-live-set':supplemental.id}):
                            !supplemental&&action('+ Add set',()=>openSupplementalSet(row.identity.slotId),busy||!canReviewSupplemental,'text',{'data-add-live-set':row.identity.slotId,title:canReviewSupplemental?'Review one additional working set':'Available after eligible ordinary working sets are logged and stock is verified'}),
                        !freestyleActive&&!supplemental&&action('+ Drop',()=>openManualAmplifier(row.identity.slotId,'drop_set'),busy||!canReviewAmplifier,'text',{'data-manual-amplifier':'drop_set',title:'Review drop set after the final eligible working set'}),
                        !freestyleActive&&!supplemental&&action('+ Myo',()=>openManualAmplifier(row.identity.slotId,'myo_reps'),busy||!canReviewAmplifier||issued?.role!=='hypertrophy_isolation','text',{'data-manual-amplifier':'myo_reps',title:'Review myo reps after the final eligible isolation set'}),
                        !freestyleActive&&!supplemental&&supportsLengthenedPartials(EXERCISES.find(e=>e.id===id))&&action('+ Partials',()=>openManualAmplifier(row.identity.slotId,'lengthened_partials'),busy||!canReviewAmplifier,'text',{'data-manual-amplifier':'lengthened_partials',title:'Review lengthened partials after the final eligible working set'}),
                        supplemental&&h('small',null,'Additional work · original progression sets unchanged')),
                    !focusMode&&finalSlotRow&&!freestyleActive&&remaining!==null&&remaining<0&&h('p',{className:'wpb-rewrite-support','data-amplifier-window-closed':true},
                        straightOnly?'The 30-second straight-set review window has closed.':'The 30-second window for extra work has closed.'),
                    finalSlotRow&&manualAmplifierReview?.slotId===row.identity.slotId&&manualAmplifierReview.workspaceRevision===screen.workspaceRevision&&
                        manualAmplifierReview.workoutRevision===active.revision&&h(AmplifierReviewDialog,{
                            review:manualAmplifierReview,exercise:exerciseName(id),remaining,busy,retry:amplifierRetry,
                            onAccept:acceptManualAmplifier,onClose:()=>{session.invalidateManualAmplifierReview();setManualAmplifierReview(null);setAmplifierRetry(false);}}),
                    finalSlotRow&&supplementalSetReview?.slotId===row.identity.slotId&&supplementalSetReview.workspaceRevision===screen.workspaceRevision&&supplementalSetReview.workoutRevision===active.revision&&h(SessionChoiceDialog,{title:'Add a working set?',onClose:()=>setSupplementalSetReview(null)},
                        h('div',{'data-live-set-review':true},h('p',null,target(supplementalSetReview.target)),
                            h('p',null,(freestyleActive?'Workout working sets ':'Weekly working sets ')+supplementalSetReview.audit.beforeSets+' → '+supplementalSetReview.audit.afterSets+(freestyleActive?'':' · session '+Math.ceil(supplementalSetReview.audit.beforeSeconds/60)+' → '+Math.ceil(supplementalSetReview.audit.afterSeconds/60)+' min.')),
                            h('p',null,'This additional set is only for today. The saved program and prescribed progression sets are unchanged.'),
                            action('Add reviewed set',acceptSupplementalSet,busy,'primary'),action('Cancel added set',()=>setSupplementalSetReview(null),busy,'text'))));
            })),
                !focusMode&&action('Add exercise',openLiveAddition,busy,'tonal',{'data-live-addition-open':true}),
                !focusMode&&workoutAddition?.workspaceRevision===screen.workspaceRevision&&workoutAddition.workoutRevision===active.revision&&
                    h(LiveAdditionPanel,{key:'addition:'+active.workoutId+':'+active.revision,dashboard:workoutAddition,review:workoutAdditionReview,busy,
                        onReview:reviewLiveAddition,onAccept:acceptLiveAddition,onCancel:()=>setWorkoutAdditionReview(null),onClose:()=>{setWorkoutAddition(null);setWorkoutAdditionReview(null);}}),
                !focusMode&&railRows.length>1&&pairTool?.workoutId!==active.workoutId&&h(LiveSequenceEditor,{key:'sequence:'+active.workoutId,active,railRows,busy,
                    onApply:sequenceChange=>run(()=>session.event({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,type:'edit_live_sequence',sequenceChange}))}),
                !focusMode&&railRows.length>1&&h(LiveRosterEditor,{key:'roster:'+active.workoutId,active,railRows,busy,
                    onApply:rosterChange=>run(()=>session.event({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,type:'edit_live_roster',rosterChange}))})),
            ))),
        page==='Workout'&&emptyFreestyle&&emptyDiscard===active.workoutId&&h(SessionChoiceDialog,{title:'Discard empty workout?',onClose:()=>setEmptyDiscard(null)},
            h('p',null,'No exercises or sets have been logged. Your previous workouts and saved plans stay unchanged.'),
            action('Discard empty workout',()=>run(()=>session.event({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,type:'discard_empty_freestyle',approved:true}),r=>{
                if(r.status==='training_ready'){setEmptyDiscard(null);setPage('Home');}
            }),busy,'primary',{'data-empty-freestyle-confirm-discard':true}),
            action('Keep workout',()=>setEmptyDiscard(null),busy,'text',{'data-empty-freestyle-cancel-discard':true})),
        page==='Workout'&&active&&compactNotesWorkout===active.workoutId&&h(SessionChoiceDialog,{title:'Workout notes',className:'wpb-compact-notes-dialog',onClose:closeCompactWorkoutNotes,dismissible:!busy},
            workoutNotes?.workoutId===active.workoutId&&workoutNotes.workspaceRevision===screen?.workspaceRevision?
                h(WorkoutNotesPanel,{dashboard:workoutNotes,busy,feedbackLocked:true,newNoteVersion,inDialog:true,
                    onScope:exerciseId=>loadWorkoutNotes(active.workoutId,exerciseId),onSave:saveWorkoutNote,onBack:closeCompactWorkoutNotes}):
                h('div',{role:'status'},busy?'Loading notes…':'Notes unavailable. Close and reopen to try again.')),
        page==='Workout'&&active&&pairTool?.workoutId===active.workoutId&&h(SessionChoiceDialog,{title:'Pair with…',className:'wpb-pair-dialog',onClose:()=>setPairTool(null)},
            h(LiveSequenceEditor,{key:'scoped-pair:'+active.workoutId+':'+pairTool.slotId,scopeSlot:pairTool.slotId,active,railRows,busy,
                onApply:sequenceChange=>run(()=>session.event({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,type:'edit_live_sequence',sequenceChange}),result=>{if(result.status==='training_ready')setPairTool(null);})}),
            action('Close exercise pairing',()=>setPairTool(null),busy,'text')),
        page==='Workout'&&active&&levelSheet?.workoutId===active.workoutId&&levelSheet.revision===active.revision&&h(LevelRemainingSheet,{active,slotId:levelSheet.slotId,drafts:levelSheet.drafts,stock:workoutView.actualEntryStock?.bySlotId?.[levelSheet.slotId],busy,onClose:()=>setLevelSheet(null),onApply:review=>run(()=>session.applyLevel({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,review,accepted:true}),settleLevel)}),
        globalSearchOpen&&searchAvailable&&h(GlobalSearchSheet,{sources:searchSources,onPick:pickGlobalSearch,onClose:()=>setGlobalSearchOpen(false),scopeDescription:'Search exercises, saved programs, completed workouts, settings and app destinations.',coverageDescription:currentWorkoutSearch?(currentWorkoutSearch.complete?'All '+currentWorkoutSearch.total+' verified completed workouts indexed. Original archive references are separate.':'Latest '+currentWorkoutSearch.workouts.length+' of '+currentWorkoutSearch.total+' verified completed workouts indexed. Open Training history for older workouts.'):'Completed workout search unavailable. Open Training history to review recorded workouts.',searchLabel:'Search exercises, programs, settings and app destinations',searchPlaceholder:'Exercises, programs, workouts, settings'}),
        calculator&&calculator.dashboard.workspaceRevision===screen?.workspaceRevision&&h(RewriteCalculator,{dashboard:calculator.dashboard,tab:calculator.tab,contextRow:calculator.contextRow,initialDraftLoad:calculator.initialDraftLoad,contextInventory:calculator.contextInventory,onClose:()=>setCalculator(null)}),
        page!=='Home'&&page!=='Workout'&&active&&h('div',{className:'wpb-rewrite-resume'},
            action('Resume workout',()=>changePage('Workout'),busy,'primary')),
        page==='Workout'&&active?h('footer',{className:'wpb-m3-workout-dock','data-workout-navigation':true,'aria-label':'Workout actions'},
            clock?.status==='workout_clock_ready'&&active.timer&&clock.remainingSeconds!==null?h(OriginalRestCard,{
                rest:clock.remainingSeconds,restMax:Math.ceil((active.timer.control?.maximumMs??(active.timer.deadline-active.timer.startedAt))/1000),
                paused:clock.paused===true,focus:focusMode,narrowSet:true,palette:THEMES[frameTheme].palette,
                formattedTime:Math.floor(clock.remainingSeconds/60)+':'+String(clock.remainingSeconds%60).padStart(2,'0'),
                exactCountdown:true,compactControls:true,disabled:busy,
                onReset:!active.timer.executionGroupId&&!active.rows.some(r=>r.kind==='extension'&&r.status==='pending')?
                    ()=>adjustRest(undefined,false,'restart'):undefined,
                onPause:!active.timer.executionGroupId&&!active.rows.some(r=>r.kind==='extension'&&r.status==='pending')&&clock.remainingSeconds>0?
                    ()=>adjustRest(undefined,false,clock.paused?'resume':'pause'):undefined,
                onBump:!active.timer.executionGroupId&&!active.rows.some(r=>r.kind==='extension'&&r.status==='pending')?
                    delta=>adjustRest(Math.max(0,Math.min(900,clock.remainingSeconds+delta))):undefined,
                onSkip:()=>adjustRest(undefined,true)},!active.timer.executionGroupId&&!active.rows.some(r=>r.kind==='extension'&&r.status==='pending')&&
                        h('details',null,h('summary',null,'Set rest time'),
                        h('form',{key:JSON.stringify(active.timer),onSubmit:e=>{
                            e.preventDefault();
                            const value=new FormData(e.currentTarget).get('remainingSeconds');
                            if(value!==null&&value!=='')void adjustRest(Number(value));
                        }},
                        h('label',null,'Set remaining rest (seconds)',h(UiField,{name:'remainingSeconds',type:'number',
                            min:0,max:900,step:1,required:true,disabled:busy,defaultValue:clock.remainingSeconds})),
                        action('Apply rest time',undefined,busy,'tonal',{type:'submit'})))):
                (active.timer||clock?.status==='workout_clock_unresolved')&&h('section',{className:'wpb-rewrite-rest-card','aria-label':'Rest timer'},
                    h('p',{'data-rest-timer':true},clock?.reason?label(clock.reason):'Clock review required'),
                    clock?.status==='workout_clock_unresolved'&&h('div',null,
                    h('p',null,label(clock.reason)),
                    action('Restart remaining rest',()=>recover('restart_remaining'),busy),
                    active.rows.some(r=>r.kind==='extension'&&r.status==='pending')||active.timer?.executionGroupId&&active.timer.nextRowId?
                        h('p',null,'Restart remaining rest to preserve the active exercise sequence.'):
                        action('Dismiss countdown',()=>recover('dismiss_countdown'),busy)),
                ),
            (levelAvailable||latestLevel||levelSaveUnknown)&&h('div',{className:'wpb-level-dock',style:{display:'flex',gap:8}},
                levelSaveUnknown?action('Retry Level save',()=>run(()=>session.retryLevelSave(),settleLevel),busy,'tonal',{'data-level-retry':true}):h(Fragment,null,
                    levelAvailable&&action('Level',e=>{
                        const scope=e.currentTarget.closest('.wpb')??e.currentTarget.closest('main')??document;
                        const mounted=[...scope.querySelectorAll('[data-row-id]')];
                        const drafts=active.rows.filter(r=>r.identity.slotId===selectedWorkoutSlot&&r.kind==='working'&&r.status==='pending').flatMap(r=>{
                            const form=mounted.find(el=>el.dataset.rowId===r.id)?.querySelector('form');
                            if(!form?.elements.load||!form.elements.reps)return r.levelDraft?[{rowId:r.id,load:r.levelDraft.load,reps:r.levelDraft.reps,unit:r.target.unit}]:[];
                            const load=form.elements.load.value.trim(),reps=form.elements.reps.value.trim();
                            return [{rowId:r.id,load:load===''?null:Number(load),reps:reps===''?null:Number(reps),unit:r.target.unit}];
                        });
                        setLevelSheet({workoutId:active.workoutId,revision:active.revision,slotId:selectedWorkoutSlot,drafts});
                    },busy,'tonal',{'data-level-open':true}),
                    latestLevel&&action('Undo Level',()=>run(()=>session.applyLevel({workspaceRevision:screen.workspaceRevision,workoutRevision:active.revision,sourceEventId:latestLevel.id,accepted:true}),settleLevel),busy,'text',{'data-level-undo':true}))),
            h(UiAction,{variant:'tonal','data-icon-only':true,'aria-label':'Previous exercise',disabled:busy||selectedWorkoutIndex===0,onClick:()=>chooseWorkoutExercise(selectedWorkoutIndex-1)},
                h(ChevronLeft,{size:22,'aria-hidden':true})),
            focusMode&&focusRow?h(UiAction,{variant:'primary',disabled:busy||focusRow.status!=='pending',onClick:submitFocusedSet,'data-workout-dock-log':true},
                h(Check,{size:18,'aria-hidden':true}),'Log set'):
            selectedWorkoutIndex<railRows.length-1?h(UiAction,{variant:'primary',disabled:busy,onClick:()=>chooseWorkoutExercise(selectedWorkoutIndex+1),
                'data-workout-next-exercise':true,'aria-label':'Next exercise: '+railRows[selectedWorkoutIndex+1].name},
                h('span',{className:'wpb-m3-workout-next-label'},h('span',{'aria-hidden':true},'Next · '),h('strong',null,railRows[selectedWorkoutIndex+1].name)),h(ChevronRight,{size:20,'aria-hidden':true})):
            canFinishWorkout?h(UiAction,{variant:'primary',onClick:()=>event('finish')},'Finish workout'):
            h(UiAction,{variant:'tonal',disabled:busy||!focusRow,onClick:()=>chooseWorkoutExercise(railRows.findIndex(r=>r.id===focusRow?.identity.slotId))},'Go to next set'),
            focusMode&&focusRow?h(UiAction,{variant:'tonal','data-icon-only':true,'aria-label':'Next exercise',disabled:busy||selectedWorkoutIndex>=railRows.length-1,onClick:()=>chooseWorkoutExercise(selectedWorkoutIndex+1)},h(ChevronRight,{size:22,'aria-hidden':true})):null):
        h('div',{className:'wpb-rewrite-navigation'},
            h(TabBar,{view:PRIMARY_TAB[page]??'home',disabled:busy,onNav:id=>{if(!busy)changePage(PRIMARY_PAGE[id]);}})));

}
