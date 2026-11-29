// Auto Coach preferences are presentation only. The cycle writer and shared builder controls remain with their existing owners.
import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';
import { useState, useRef } from 'react';
import { SPLITS, SESSIONS, splitSupportsTrainingDays, autoCoachNextRoundSettings } from './engine-api.js';
import { UiAction, UiChoice, UiField, UiSummary } from './ui-primitives.js';
import { SessionChoiceDialog } from './session-choice-dialog.js';
import { futureFixedSplitOptions } from './next-engine/adaptive-cycle-upgrade.js';
import { publicSplitName } from './next-engine/method-policy.js';

export function AutoCoachRoundPreferences({cycle,onClose,onSave,StepBody}) {
    const [settings,setSettings]=useState(()=>autoCoachNextRoundSettings(cycle));
    const [busy,setBusy]=useState(false), [error,setError]=useState("");
    const lock=useRef(false);
    const set=patch=>setSettings(prev=>({...prev,...patch}));
    const field=(label,value,items,onChange)=>_jsxs("label",{className:"wpb-ui-stack",children:[label,_jsx(UiField,{as:"select","aria-label":label,value,onChange:e=>onChange(e.target.value),children:items.map(([v,t])=>_jsx("option",{value:v,children:t},v))})]});
    const submit=async value=>{
        if(lock.current)return;
        lock.current=true;setBusy(true);setError("");
        try{await onSave(cycle,value);onClose();}
        catch(e){setError(e?.message||"Couldn't save the next-round preferences.");}
        finally{lock.current=false;setBusy(false);}
    };
    const availableSplits=Object.entries(SPLITS).filter(([id])=>splitSupportsTrainingDays(id,settings.days));
    const focusTotal=Object.values(settings.focus).reduce((a,b)=>a+b,0);
    return _jsx(SessionChoiceDialog,{title:"Auto Coach · next round",onClose,dismissible:!busy,className:"wpb-program-revision",footer:_jsxs("div",{className:"wpb-program-revision-footer",children:[
        _jsx(UiAction,{variant:"primary",disabled:busy,onClick:()=>submit(settings),children:busy?"Saving…":"Save for next round"}),
        cycle.nextEngineCycle.pendingPreferences&&_jsx(UiAction,{disabled:busy,onClick:()=>submit(null),children:"Clear scheduled changes"})
    ]}),children:_jsxs("div",{className:"wpb-ui-stack",children:[
        _jsx("p",{className:"wpb-type-support-muted",children:"Save preferences for the next round. Your current round, issued workouts, history and recovery stay intact. The coach will audit the new plan at rollover; if it cannot meet the constraints, nothing advances."}),
        _jsxs("fieldset",{className:"wpb-wizard-step wpb-ui-stack",disabled:busy,children:[
            _jsx("legend",{children:"Next-round preferences"}),
            _jsx("h3",{children:"Training direction"}),
            _jsx("div",{role:"group","aria-label":"Training goal",className:"wpb-ui-stack",children:[["hypertrophy","Hypertrophy"],["strength","Strength"],["both","Strength and size"]].map(([goal,label])=>_jsx(UiChoice,{kind:"filter",selected:settings.goal===goal,onClick:()=>set({goal}),children:label},goal))}),
            _jsx("h3",{children:"Availability and schedule"}),
            field("Days per week",settings.days,[2,3,4,5,6].map(n=>[n,String(n)]),v=>{const days=Number(v);set({days,split:settings.split==="auto"||splitSupportsTrainingDays(settings.split,days)?settings.split:"auto"});}),
            field("Weekly split",settings.split,[["auto","Coach selects"],...availableSplits.map(([id,row])=>[id,publicSplitName(id,row.name)])],split=>set({split})),
            field("Session length",settings.session,SESSIONS.map(row=>[row.id,row.label]),session=>set({session})),
            _jsx("h3",{children:"Adaptation permissions"}),
            _jsx(UiChoice,{kind:"filter",selected:settings.adaptTrainingSplit,onClick:()=>set({adaptTrainingSplit:!settings.adaptTrainingSplit}),children:"Allow split changes between future blocks"}),
            settings.split==="auto"&&_jsx("p",{className:"wpb-type-support-muted",children:"The next round starts with a coach-selected split. Between-block changes follow your separate setting."}),
            _jsx("h3",{children:"Training priorities"}),
            settings.goal!=="hypertrophy"&&_jsxs("details",{children:[_jsx(UiSummary,{children:"Strength priorities"}),_jsx(StepBody,{stepKey:"strengthPreferences",config:{...settings,strengthPreferences:settings.strengthPreferences||undefined},set})]}),
            _jsxs("details",{children:[_jsx(UiSummary,{children:"Muscle focus"}),_jsx(StepBody,{stepKey:"focus",config:settings,set,focusTotal})]}),
            _jsxs("details",{children:[_jsx(UiSummary,{children:"Muscles to reduce"}),_jsx(StepBody,{stepKey:"reduce",config:settings,set})]})]}),
        error&&_jsx("p",{role:"alert",className:"wpb-build-alert",children:error})]})});
}

export function CycleFutureSplitChoices({cycle,current,onRefresh}) {
    const fixedOptions=futureFixedSplitOptions(cycle);
    const stored=cycle.adaptiveUpgrade?.fixedSplit;
    const preferred=[stored,current?.config?.split,cycle.nextEngineCycle?.baseConfig?.split].find(split=>fixedOptions.includes(split));
    const [choice,setChoice]=useState(()=>cycle.adaptTrainingSplit?"adaptive":preferred??"adaptive");
    const currentChoice=choice==="adaptive"||fixedOptions.includes(choice)?choice:"adaptive";
    const featured=preferred??fixedOptions[0];
    const other=fixedOptions.filter(split=>split!==featured);
    const splitChoice=split=>_jsx(UiChoice,{kind:"filter",selected:currentChoice===split,onClick:()=>setChoice(split),children:"Keep "+publicSplitName(split)+" for future blocks"},split);
    return _jsxs("fieldset",{className:"wpb-wizard-step wpb-ui-stack",children:[
        _jsx("legend",{children:"Future training splits"}),
        _jsx("p",{className:"wpb-type-support-muted",children:"Current and completed workouts stay unchanged."}),
        _jsx(UiChoice,{kind:"filter",selected:currentChoice==="adaptive",onClick:()=>setChoice("adaptive"),children:"Optimize each phase"}),
        featured&&splitChoice(featured),
        !fixedOptions.length&&_jsx("p",{className:"wpb-type-support-muted",children:"Your authored phase schedules do not share one compatible fixed split."}),
        other.length>0&&_jsxs("details",{children:[
            _jsx(UiSummary,{children:other.includes(currentChoice)?"Other splits · "+publicSplitName(currentChoice)+" selected":"Other compatible splits · "+other.length}),
            _jsx("div",{className:"wpb-ui-stack",children:other.map(splitChoice)})
        ]}),
        _jsx(UiAction,{variant:"tonal",onClick:()=>onRefresh(currentChoice==="adaptive"?null:currentChoice),children:currentChoice==="adaptive"?(cycle.adaptExercises&&cycle.adaptTrainingSplit?"Refresh future blocks for this gym":"Upgrade future blocks to adaptive"):"Apply fixed split to future previews"})
    ]});
}
