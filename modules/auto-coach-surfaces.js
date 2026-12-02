// Auto Coach preferences are presentation only. The cycle writer and shared builder controls remain with their existing owners.
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from 'react/jsx-runtime';
import { useState, useRef } from 'react';
import { SPLITS, SESSIONS, splitSupportsTrainingDays, autoCoachNextRoundSettings } from './engine-api.js';
import { UiAction, UiChoice, UiField, UiSummary, UiCard, UiListItem, UiClickable } from './ui-primitives.js';
import { Play, Activity, ChevronRight } from 'lucide-react';
import { SessionChoiceDialog } from './session-choice-dialog.js';
import { futureFixedSplitOptions } from './next-engine/adaptive-cycle-upgrade.js';
import { publicSplitName } from './next-engine/method-policy.js';

// Shared athlete-owned pressing control; not a strength-priority selector.
export function CycleAdaptExerciseChoice({enabled,onChange,Check}) {
    return _jsxs(UiClickable, { type: "button", onClick: () => onChange(v => !v), role: "checkbox",
                "aria-checked": enabled, "aria-label": "Adapt exercises to each phase",
                className: "wpb-ui-card wpb-wizard-cycle-adapt", children: [
                    _jsx("div", { className: "wpb-wizard-cycle-check", "aria-hidden": true,
                        children: enabled && _jsx(Check, { size: 13 }) }),
                    _jsxs("div", { className: "wpb-wizard-mode-copy", children: [
                        _jsx("div", { className: "wpb-wizard-mode-title", children: "Adapt exercises to each phase" }),
                        _jsx("div", { className: "wpb-wizard-mode-sub", children: "Real block history may change compatible exercises at the next phase while protecting successful lifts. Turn this off to preserve the exercise skeleton unless you explicitly change a block's weekly split, training days or priority lift." })
                    ] })
                ] });
}

export function PressingPreferenceChoice({value,set}) {
    return _jsxs("fieldset",{className:"wpb-wizard-step wpb-ui-stack",children:[
        _jsx("legend",{children:"Pressing preference · all phases"}),
        _jsx("p",{className:"wpb-type-support-muted",children:"Bench choices replace compound overhead pressing, not shoulder isolation. Your gym must support the chosen movement."}),
        _jsx("div",{className:"wpb-ui-row",role:"group","aria-label":"Pressing preference",children:[["","Coach selects"],["barbell_ohp","Overhead press"],["inc-bb-bench","Incline bench"],["barbell_bench","Flat bench"]].map(([id,label])=>_jsx(UiChoice,{kind:"filter",selected:(value||"")===id,onClick:()=>set({pressingPreference:id||null}),children:label},id))})
    ]});
}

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
        _jsx("p",{className:"wpb-type-support-muted",children:"Changes begin next round. Current training, issued workouts, history and recovery stay intact. Auto Coach checks your new preferences before advancing."}),
        _jsxs("fieldset",{className:"wpb-wizard-step wpb-ui-stack","aria-label":"Next-round preferences",disabled:busy,children:[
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
            _jsx(PressingPreferenceChoice,{value:settings.pressingPreference,set}),
            settings.goal!=="hypertrophy"&&_jsxs("details",{children:[_jsx(UiSummary,{children:"Strength priorities"}),_jsx(StepBody,{stepKey:"strengthPreferences",config:{...settings,strengthPreferences:settings.strengthPreferences||undefined},set})]}),
            _jsxs("details",{children:[_jsx(UiSummary,{children:"Muscle focus"}),_jsx(StepBody,{stepKey:"focus",config:settings,set,focusTotal})]}),
            _jsxs("details",{children:[_jsx(UiSummary,{children:"Muscles to reduce"}),_jsx(StepBody,{stepKey:"reduce",config:settings,set})]})]}),
        error&&_jsx("p",{role:"alert",className:"wpb-build-alert",children:error})]})});
}

export function CycleFutureSplitChoices({cycle,current,onRefresh}) {
    const fixedOptions=futureFixedSplitOptions(cycle);
    const stored=cycle.adaptiveUpgrade?.fixedSplit;
    const preferred=[stored,current?.config?.split,cycle.nextEngineCycle?.baseConfig?.split].find(split=>fixedOptions.includes(split));
    const [choice,setChoice]=useState("saved");
    const currentChoice=choice==="adaptive"||fixedOptions.includes(choice)?choice:"saved";
    const featured=preferred??fixedOptions[0];
    const other=fixedOptions.filter(split=>split!==featured);
    const splitChoice=split=>_jsx(UiChoice,{kind:"filter",selected:currentChoice===split,onClick:()=>setChoice(split),children:"Keep "+publicSplitName(split)+" for future blocks"},split);
    return _jsxs("fieldset",{className:"wpb-cycle-split-options wpb-ui-stack",children:[
        _jsx("legend",{children:"Future training splits"}),
        _jsx("p",{className:"wpb-type-support-muted",children:"Review proposed working sets and exercises before saving a refresh."}),
        _jsx(UiChoice,{kind:"filter",selected:currentChoice==="saved",onClick:()=>setChoice("saved"),children:"Keep each block’s split"}),
        _jsx(UiChoice,{kind:"filter",selected:currentChoice==="adaptive",onClick:()=>setChoice("adaptive"),children:"Optimize each phase"}),
        featured&&splitChoice(featured),
        !fixedOptions.length&&_jsx("p",{className:"wpb-type-support-muted",children:"Your authored phase schedules do not share one compatible fixed split."}),
        other.length>0&&_jsxs("details",{children:[
            _jsx(UiSummary,{children:other.includes(currentChoice)?"Other splits · "+publicSplitName(currentChoice)+" selected":"Other compatible splits · "+other.length}),
            _jsx("div",{className:"wpb-ui-stack",children:other.map(splitChoice)})
        ]}),
        _jsx(UiAction,{variant:"tonal",onClick:()=>onRefresh(currentChoice==="adaptive"?null:currentChoice),children:currentChoice==="saved"?"Refresh future blocks for this gym":currentChoice==="adaptive"?"Review adaptive future blocks":"Review fixed split for future blocks"})
    ]});
}

// Shared presentation for cycle setup and next-round editing. Two exposures
// require two available training days; changing a shortcut cannot exceed capacity.
export function SecondPressingChoice({selected,set,days}) {
    if (!selected || days<2) return null;
    return _jsxs(UiCard,{className:"wpb-ui-stack",children:[
                _jsx("strong",{children:"Second pressing day"}),
                _jsx("p",{className:"wpb-type-support-muted",children:"Choose a bench variation to train bench twice a week and remove overhead press as a strength target."}),
                _jsx("div",{className:"wpb-ui-row",children:[["barbell_bench","Flat bench"],["inc-bb-bench","Incline bench"]].map(([exercise,label])=>
                    _jsx(UiChoice,{kind:"filter",selected:selected.overhead_press?.priority==="excluded"&&selected.bench_press?.secondaryExerciseId===exercise&&selected.bench_press?.frequency>=2,
                        onClick:()=>set({strengthPreferences:{...selected,
                            bench_press:{priority:selected.bench_press?.priority && selected.bench_press.priority!=="excluded"?selected.bench_press.priority:"primary",frequency:Math.min(days,3,Math.max(2,selected.bench_press?.frequency||0)),secondaryExerciseId:exercise},
                            overhead_press:{priority:"excluded"}}}),children:label},exercise))})
            ]});
}

// Current action and measured evidence stay distinct from forecast and consent.
export function CoachingActionEvidence({done,current,activeCursor,sessions,onNextWorkout=null}) {
    // B1092: two rows inside the coaching hero; the action row opens the next workout.
    const action=activeCursor?.dayLabel?`${activeCursor.isDeload?"Deload":`Week ${activeCursor.weekIndex}`} \u00B7 ${activeCursor.dayLabel}`:current?"Open the current block to review your training.":"Current workout not available";
    return _jsxs("div",{className:"wpb-coach-rows",children:[!done&&_jsx("section",{"aria-label":"Current coaching action",children:_jsx(UiListItem,{className:"wpb-coach-row",onClick:onNextWorkout||undefined,
            leading:_jsx(Play,{size:18,"aria-hidden":true}),overline:"Your next action",headline:action,trailing:onNextWorkout?_jsx(ChevronRight,{size:18,"aria-hidden":true}):null})}),
        _jsx("section",{"aria-label":"Coaching evidence",children:_jsx(UiListItem,{className:"wpb-coach-row",leading:_jsx(Activity,{size:18,"aria-hidden":true}),overline:"What your coach knows",
            headline:sessions>0?`${sessions} sessions logged in this round`:"No sessions logged in this round yet",
            supporting:"Your next phase review uses recorded performance and recovery. A forecast is not a measured result."})})]});
}

export function coachingStrategyRows({cfg,current,snap,queued,goal,queuedGoal}) {
    const splitName=id=>id==="auto"?"Coach selects":publicSplitName(id,SPLITS[id]?.name)||"Not available";
    const capacity=id=>SESSIONS.find(s=>s.id===id)?.label||"Not available";
    const settingsRows=[["Goal",goal],["Training schedule",`${cfg.days??current?.days?.length??"—"} days/week`],["Session capacity",capacity(cfg.session)],["Current split",splitName(current?.config?.split)],["Future split adaptation",snap.adaptTrainingSplit?"Enabled":"Fixed"]];
    const queuedRows=queued?[["Goal",queuedGoal],["Schedule",`${queued.days} days/week`],["Split",splitName(queued.split)],["Session capacity",capacity(queued.session)]]:[];
    return {settingsRows,queuedRows};
}
