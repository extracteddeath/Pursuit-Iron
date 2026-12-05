import {createElement as h,useEffect,useRef,useState} from 'react';
import {UiAction,UiCard,UiChoice,UiField,UiSectionTitle,UiTag} from '../modules/ui-primitives.js';
import {continuousPreset} from './continuous-policy.mjs';

// Isolated replacement screen candidate. The controller owns all training
// data; this component owns presentation and transient form inputs only.
// No incumbent App.js, engine-api.js, storage access or prescription math.
const label=id=>String(id??'').replace(/[_:-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const action=(title,onClick,disabled=false,variant='tonal',props={})=>
    h(UiAction,{variant,onClick,disabled,...props},title);
const target=t=>t?`${t.load} ${t.unit} · ${t.reps} reps · ${t.rir===null?'RIR not set':t.rir+' RIR'}`:'Not issued';
const section=(title,children)=>h(UiCard,{as:'section',className:'wpb-rewrite-card'},
    h(UiSectionTitle,null,title),children);
function sessionOutline(session){
    return h('ul',null,session.exercises.map(e=>h('li',{key:e.slotId},
        label(e.exerciseId)+' · '+e.sets+' sets')));
}
function WorkoutRow({row,busy,onEvent}){
    const done=row.status==='performed',editable=row.status==='pending'||done&&row.kind!=='extension';
    return h(UiCard,{as:'section','data-row-id':row.id,'data-row-status':row.status,className:'wpb-rewrite-card'},
        h('h3',null,label(row.identity.exerciseId)+' · '+(row.position??row.kind)),
        h('p',{'data-target':true},target(row.target)),
        h(UiTag,null,label(row.status)),
        done&&h('p',{'data-actual':true},'Actual: '+target(row.actual)),
        editable&&h('form',{key:JSON.stringify([row.status,row.actual??row.target]),onSubmit:event=>{
            event.preventDefault();
            const f=new FormData(event.currentTarget),load=f.get('load'),reps=f.get('reps'),rir=f.get('rir');
            if(load===null||load===''||reps===null||reps==='')return;
            onEvent(done?'edit_actual':'complete',row.id,{load:Number(load),reps:Number(reps),
                rir:rir===''?null:Number(rir),unit:row.target.unit});
        }},
        h('label',null,'Load ('+row.target.unit+')',h(UiField,{name:'load',type:'number',min:0,step:'0.01',required:true,
            disabled:busy,defaultValue:(row.actual??row.target).load})),
        h('label',null,'Reps',h(UiField,{name:'reps',type:'number',min:1,max:100,step:1,required:true,
            disabled:busy,defaultValue:(row.actual??row.target).reps})),
        h('label',null,'RIR (optional)',h(UiField,{name:'rir',type:'number',min:0,max:10,step:1,
            disabled:busy,defaultValue:(row.actual??row.target).rir??''})),
        action(done?'Save actual':'Complete set',undefined,busy,'primary',{type:'submit'})),
        row.status==='pending'&&action(row.kind==='extension'?'Stop extensions':'Skip set',
            ()=>onEvent(row.kind==='extension'?'stop_extensions':'skip',row.id),busy),
        row.kind!=='extension'&&(done||row.status==='skipped')&&action('Undo set',()=>onEvent('undo',row.id),busy));
}
function CoachSettings({mode,busy,onReview}){
    const [preset,setPreset]=useState(mode.preset);
    const [permissions,setPermissions]=useState(()=>Object.fromEntries(mode.permissions.map(p=>[p.id,p.enabled])));
    const choose=value=>{
        setPreset(value);
        const next=continuousPreset(value);
        if(next.status==='continuous_ready')setPermissions(next.configuration.permissions);
    };
    return h('form',{onSubmit:e=>{e.preventDefault();onReview({kind:'coaching',preset,permissions});}},
        h('p',null,'Control future coaching decisions. Existing prescribed weeks are not regenerated.'),
        h('div',null,['guided','auto_coach'].map(p=>h(UiChoice,{key:p,selected:preset===p,disabled:busy,onClick:()=>choose(p)},label(p)))),
        mode.permissions.map(p=>h('label',{key:p.id},h(UiField,{type:'checkbox',checked:permissions[p.id],disabled:busy,
            onChange:e=>setPermissions(old=>({...old,[p.id]:e.target.checked}))}),p.label)),
        action('Review coaching permissions',undefined,busy,'primary',{type:'submit'}));
}
function ScheduleSettings({view,busy,onReview}){
    const calendar=view.calendar,plan=view.plan;
    const dayIds=[...new Set(plan.calendar.entries.filter(e=>e.status==='planned').map(e=>e.dayId))];
    const [mode,setMode]=useState(calendar.mode);
    const [anchor,setAnchor]=useState(calendar.today);
    const [offsets,setOffsets]=useState(()=>Object.fromEntries((plan.calendar.patterns??[]).map(p=>[p.dayId,p.offset])));
    const [date,setDate]=useState(calendar.next?.date??calendar.today);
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
            action('Review reschedule',undefined,busy,'tonal',{type:'submit'})));
}

export function RewriteTrainingScreen({session}){
    const [screen,setScreen]=useState(null),[page,setPage]=useState('Home'),
        [busy,setBusy]=useState(false),[message,setMessage]=useState(''),
        [preview,setPreview]=useState(null),[equipment,setEquipment]=useState(null),
        [clock,setClock]=useState(null),[planWeek,setPlanWeek]=useState(null),
        [comparison,setComparison]=useState(null),[settingsReview,setSettingsReview]=useState(null),
        [undoRevision,setUndoRevision]=useState(null);
    const pending=useRef(false),generation=useRef(0);
    const active=screen?.view?.activeWorkout;
    async function run(command,after){
        if(pending.current)return;
        pending.current=true;setBusy(true);setMessage('');
        const token=generation.current;
        try{
            const result=await command();
            if(token!==generation.current)return;
            if(result?.reason&&!['training_ready','workout_start_review','screen_equipment_review','training_screen_ready','training_screen_selection_required'].includes(result.status))
                setMessage(label(result.reason));
            if(after)after(result);
            const next=await session.read();
            if(token===generation.current){
                setScreen(next);
                if(next.status==='training_screen_ready'&&next.selectionLocked&&!screen?.selectionLocked)setPage('Workout');
                if(next.reason)setMessage(label(next.reason));
            }
        }catch(error){if(token===generation.current)setMessage(label(error?.message??'Training command failed'));}
        finally{pending.current=false;if(token===generation.current)setBusy(false);}
    }
    useEffect(()=>{
        void run(()=>session.read());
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
        return ()=>{stopped=true;clearInterval(timer);};
    },[session,active?.workoutId,active?.revision]);
    const changePage=name=>{setPage(name);setPreview(null);setEquipment(null);setSettingsReview(null);};
    const select=id=>run(()=>session.select(id),()=>{setPreview(null);setEquipment(null);setComparison(null);setPlanWeek(null);setSettingsReview(null);setUndoRevision(null);});
    const reviewEquipment=(selections=[])=>run(()=>session.reviewEquipment({selections}),result=>{
        setEquipment(result.status==='screen_equipment_review'?result:null);setPreview(null);
    });
    const changeEquipment=(slotId,changes)=>{
        const selections=equipment.bindings.map(b=>b.slotId===slotId?{...b.request,...changes}:b.request);
        void reviewEquipment(selections);
    };
    const reviewStart=event=>{
        event.preventDefault();
        setPreview(null);
        const data=new FormData(event.currentTarget);
        const calibrations=equipment.bindings.flatMap(b=>{
            const v=data.get(b.slotId);
            return v===null||v===''?[]:[{slotId:b.slotId,load:Number(v)}];
        });
        void run(()=>session.reviewStart({workspaceRevision:equipment.workspaceRevision,calibrations,
            selections:equipment.bindings.map(b=>b.request)}),
            result=>setPreview(result.status==='workout_start_review'?result:null));
    };
    const event=(type,rowId,actual)=>run(()=>session.event({workspaceRevision:screen.workspaceRevision,
        workoutRevision:active.revision,type,rowId,actual}),result=>{
        if(type==='finish'&&result.status==='training_ready'){setPage('Home');setPreview(null);setEquipment(null);}
    });
    const adjustRest=(remainingSeconds,dismiss=false)=>run(()=>session.adjustRest({workspaceRevision:screen.workspaceRevision,
        workoutRevision:active.revision,timer:active.timer,remainingSeconds,dismiss}));
    const recover=choice=>run(()=>session.recoverClock({workspaceRevision:screen.workspaceRevision,
        workoutRevision:active.revision,choice,accepted:true}));
    const v=screen?.view,next=v?.nextSession;
    const week=v?.plan.weeks.find(w=>w.id===(planWeek??next?.weekId))??v?.plan.weeks.at(-1);
    const compared=comparison?.workspaceRevision===screen?.workspaceRevision&&comparison?.planId===screen?.selectedPlanId?comparison:null;
    const reviewComparison=()=>run(()=>session.comparePlan({workspaceRevision:screen.workspaceRevision}),result=>{
        setComparison(result.status==='plan_comparison_ready'?result:null);
    });
    const reviewSettings=values=>{
        setSettingsReview(null);
        return run(()=>session.reviewPlanSettings({workspaceRevision:screen.workspaceRevision,...values}),result=>{
            if(result.status==='operation_review')setSettingsReview(result);
        });
    };
    const reviewReconstruction=operation=>{
        setSettingsReview(null);
        return run(()=>session.reviewReconstruction({workspaceRevision:screen.workspaceRevision,operation,
            ...(['restart','duplicate'].includes(operation)?{calendar:{mode:'flexible'}}:{})}),result=>{
            if(result.status==='operation_review')setSettingsReview(result);
            else if(result.status==='operation_unchanged')setMessage('Already up to date. No programming changes were needed.');
        });
    };
    const applySettings=()=>run(()=>session.acceptPlanSettings({accepted:true,
        fingerprint:settingsReview.approvalFingerprint}),result=>{
        if(['transaction_committed','transaction_already_applied'].includes(result.status)){
            setUndoRevision(result.workspace.revision);setSettingsReview(null);setComparison(null);
        }else if(result.reason!=='PERSISTENCE_RESULT_UNKNOWN')setSettingsReview(null);
    });
    const undoSettings=()=>run(()=>session.undoPlanSettings({accepted:true,workspaceRevision:screen.workspaceRevision}),result=>{
        if(['transaction_undone','transaction_already_applied'].includes(result.status)){
            setUndoRevision(null);setSettingsReview(null);setComparison(null);
        }
    });
    const visibleSettings=settingsReview?.proposal.workspaceRevision===screen?.workspaceRevision&&
        settingsReview?.proposal.sourcePlanId===screen?.selectedPlanId?settingsReview:null;
    const reconstruction=visibleSettings&&['optimize','refresh','restart','duplicate'].includes(visibleSettings.proposal.operation);
    const name=screen?.library?.find(p=>p.id===screen.selectedPlanId)?.name;
    return h('main',{className:'wpb wpb-rewrite-training','aria-busy':busy},
        h('header',null,h('h1',null,page),name&&h('p',null,name)),
        h('nav',{'aria-label':'Training screens'},['Home','Plan','Program','Workout'].map(n=>
            h(UiChoice,{key:n,kind:'tab',selected:page===n,disabled:busy,onClick:()=>changePage(n)},n))),
        message&&h('p',{role:'status'},message),
        !screen?h('p',{role:'status'},'Opening training workspace…'):null,
        screen&&page!=='Workout'&&section('Training library',h('div',null,screen.library?.map(p=>
            h(UiChoice,{key:p.id,selected:p.id===screen.selectedPlanId,disabled:busy||screen.selectionLocked,
                onClick:()=>select(p.id)},p.name)))),
        v&&page==='Home'&&section(active?'Workout in progress':'Next workout',
            h('div',null,next&&h('p',{'data-next-session':next.session.dayId},'Week '+next.absoluteWeek+' · '+label(next.session.dayId)),
                next&&sessionOutline(next.session),
                active?action('Resume workout',()=>changePage('Workout'),busy,'primary'):
                    v.canStart?action('Review workout',()=>reviewEquipment(),busy,'primary'):
                        h('p',null,next?'Not scheduled for today':'No remaining workouts'))),
        v&&page==='Plan'&&week&&section('Weekly training plan',h('div',null,
            h('label',null,'Training week',h(UiField,{as:'select',value:week.id,disabled:busy,onChange:e=>setPlanWeek(e.target.value)},
                v.plan.weeks.map(w=>h('option',{key:w.id,value:w.id},'Week '+w.absoluteWeek+' · '+label(w.phase))))),
            h('h3',null,'Week '+week.absoluteWeek+' · '+label(week.phase)),
            week.sessions.map(day=>h('section',{key:day.dayId,'data-plan-session':day.dayId},
                h('h4',null,label(day.dayId)),sessionOutline(day))))),
        v&&page==='Program'&&section('Program and cycle',h('div',null,
            h('p',null,v.mode.status==='mode_ready'?(v.mode.presetTitle??label(v.mode.mode)):label(v.mode.reason)),
            v.mode.coaching&&h('p',null,'Coaching: '+label(v.mode.coaching.state)),
            [...new Set(v.plan.weeks.map(w=>w.blockId))].map(blockId=>{
                const weeks=v.plan.weeks.filter(w=>w.blockId===blockId);
                return h('p',{key:blockId},label(weeks[0].phase)+' · '+weeks.length+' weeks');
            }),
            action('Compare training blocks',reviewComparison,busy,'primary'),
            compared&&h('div',{'data-block-comparison':true},
                h('p',null,'Planned working sets per week. Observed values include complete verified weeks only.'),
                compared.blocks.map(b=>h(UiCard,{key:b.blockId,className:'wpb-rewrite-card'},
                    h('h3',null,label(b.phase)),
                    h('p',null,'Planned: '+b.plannedAverageWorkingSets+' working sets/week'),
                    h('p',null,b.observedAverageWorkingSets===null?'Observed: not enough completed data':
                        'Observed: '+b.observedAverageWorkingSets+' working sets/week'),
                    h('p',null,b.completedObservedWeeks+' of '+b.weekCount+' verified weeks'),
                    h('dl',null,Object.entries(b.plannedAverageMilliSets).filter(([id,n])=>id.startsWith('direct.')&&n>0)
                        .map(([id,n])=>h('div',{key:id},h('dt',null,label(id.slice(7))),h('dd',null,(n/1000).toLocaleString(undefined,{maximumFractionDigits:2})+' direct sets/week'))))))))),
        v&&page==='Program'&&section('Program management',h('div',null,
            v.plan.constructionRecipe?
                h('div',null,
                    h('p',null,'Optimize and Refresh review unissued weeks only. Restart and Duplicate create a separate plan with flexible scheduling.'),
                    ['optimize','refresh','restart','duplicate'].map(op=>action(label(op),()=>reviewReconstruction(op),
                        busy||!!active||(['optimize','refresh'].includes(op)&&!v.plan.weeks.some(w=>w.status==='planned')),
                        'tonal',{key:op}))):
                h('p',null,'This plan needs a verified construction mapping before it can be regenerated. Your existing training is retained.'))),
        v&&page==='Program'&&section('Training schedule',h(ScheduleSettings,{
            key:v.plan.id+':'+v.plan.revision,view:v,busy:busy||!!active,onReview:reviewSettings})),
        v&&page==='Program'&&v.mode.canConfigure&&section('Coaching permissions',h(CoachSettings,{
            key:v.plan.id+':'+v.plan.revision,mode:v.mode,busy:busy||!!active,onReview:reviewSettings})),
        page==='Program'&&visibleSettings&&section(reconstruction?'Review '+label(visibleSettings.proposal.operation):'Review plan settings',h('div',{'data-settings-review':true},
            h('p',null,reconstruction?'Review the exact proposed weeks before applying. The source plan and recorded workouts remain protected.':
                'Only the reviewed settings will change. Recorded workouts and prescribed sets are retained.'),
            reconstruction?h('div',null,visibleSettings.proposal.diff.map(d=>h(UiCard,{key:d.week,className:'wpb-rewrite-card'},
                h('h3',null,'Week '+d.week),
                h('p',null,d.previousSets+' → '+d.proposedSets+' working sets'),
                h('p',null,(d.added?.length??0)+' added · '+(d.removed?.length??0)+' removed · '+(d.changed?.length??0)+' changed slots'),
                d.removed?.length?h('p',null,'Removed: '+d.removed.map(label).join(', ')):null,
                d.added?.length?h('p',null,'Added: '+d.added.map(label).join(', ')):null,
                d.doseComparison?.status!=='dose_comparison_ready'?h('p',null,'Detailed dose comparison unavailable'):null))):
            visibleSettings.proposal.operation==='configure_continuous'?
                h('ul',null,Object.entries(visibleSettings.proposal.plan.continuous.permissions).map(([id,value])=>
                    h('li',{key:id},label(id)+': '+(value?'Allowed':'Not allowed')))):
                h('ul',null,visibleSettings.proposal.diff.slice(0,12).map((d,i)=>h('li',{key:i},
                    label(d.kind??d.status??'Schedule change')+' · '+(d.from??'Flexible')+' → '+(d.to??'Flexible')))),
            action(reconstruction?'Apply reviewed plan':'Apply reviewed settings',applySettings,busy,'primary'),
            action('Cancel review',()=>setSettingsReview(null),busy))),
        page==='Program'&&undoRevision===screen?.workspaceRevision&&action('Undo last settings change',undoSettings,busy),
        equipment&&page==='Home'&&!active&&section('Equipment and starting loads',
            h('form',{onSubmit:reviewStart},equipment.bindings.map(b=>{
                const current=b.review.binding;
                const gym=b.gyms.find(g=>g.id===(b.request.gymId??current?.gymId));
                const variant=gym?.variants.find(v=>v.id===(b.request.equipmentInstanceId??current?.equipmentInstanceId));
                const selectField=(title,value,choices,onChange)=>h('label',null,title,
                    h(UiField,{as:'select',value:value??'',disabled:busy,onChange:e=>onChange(e.target.value)},
                        h('option',{value:'',disabled:true},'Choose '+title.toLowerCase()),
                        choices.map(v=>h('option',{key:v.id,value:v.id},v.label))));
                return h('div',{key:b.slotId},
                    h('h3',null,label(b.exerciseId)),
                    selectField('Gym',gym?.id,b.gyms,gymId=>{
                        changeEquipment(b.slotId,{gymId,equipmentInstanceId:undefined,attachmentId:undefined});
                    }),
                    gym&&selectField('Machine or equipment',variant?.id,gym.variants,equipmentInstanceId=>{
                        changeEquipment(b.slotId,{gymId:gym.id,equipmentInstanceId,attachmentId:undefined});
                    }),
                    variant&&selectField('Attachment',current?.attachmentId,variant.attachments.map(id=>({id,label:label(id)})),attachmentId=>{
                        changeEquipment(b.slotId,{gymId:gym.id,equipmentInstanceId:variant.id,attachmentId});
                    }),
                    b.review.status==='gym_binding_ready'?
                        h('label',null,'Optional reviewed starting load ('+current.inventory.unit+')',
                            h(UiField,{key:JSON.stringify(current),name:b.slotId,type:'number',min:0,step:'0.01',disabled:busy})):
                        h('p',{role:'status'},label(b.review.reason)));
            }),
                action('Review prescribed sets',undefined,busy||equipment.bindings.some(b=>b.review.status!=='gym_binding_ready'),
                    'primary',{type:'submit'}))),
        preview&&page==='Home'&&!active&&section('Confirm workout',h('div',null,
            preview.rows.map(row=>h('p',{key:row.id,'data-preview-row':row.id},label(row.identity.exerciseId)+' · '+target(row.target))),
            action('Start reviewed workout',()=>run(()=>session.acceptStart(),result=>{
                setPreview(null);setEquipment(null);if(result.status==='training_ready')setPage('Workout');
            }),busy,'primary'))),
        page==='Workout'&&(!active?h('p',null,'No active workout'):h('div',null,
            section('Rest timer',h('div',null,
                h('p',{'data-rest-timer':true},clock?.status==='workout_clock_ready'?
                    (clock.remainingSeconds===null?'No countdown':clock.remainingSeconds+' seconds remaining'):
                    (clock?.reason?label(clock.reason):'Clock review required')),
                clock?.status==='workout_clock_ready'&&active.timer&&h('div',null,
                    !active.timer.executionGroupId&&!active.rows.some(r=>r.kind==='extension'&&r.status==='pending')&&
                        h('form',{key:JSON.stringify(active.timer),onSubmit:e=>{
                            e.preventDefault();
                            const value=new FormData(e.currentTarget).get('remainingSeconds');
                            if(value!==null&&value!=='')void adjustRest(Number(value));
                        }},
                        h('label',null,'Set remaining rest (seconds)',h(UiField,{name:'remainingSeconds',type:'number',
                            min:0,max:900,step:1,required:true,disabled:busy,defaultValue:clock.remainingSeconds})),
                        action('Apply rest time',undefined,busy,'tonal',{type:'submit'})),
                    action('Dismiss rest',()=>adjustRest(undefined,true),busy)),
                clock?.status==='workout_clock_unresolved'&&h('div',null,
                    h('p',null,label(clock.reason)),
                    action('Restart remaining rest',()=>recover('restart_remaining'),busy),
                    action('Dismiss countdown',()=>recover('dismiss_countdown'),busy)))),
            active.rows.map(row=>h(WorkoutRow,{key:row.id,row,busy,onEvent:event})),
            action('Finish workout',()=>event('finish'),busy||active.rows.some(r=>r.status==='pending'),'primary'))));
}
