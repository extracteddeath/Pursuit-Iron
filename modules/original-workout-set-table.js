// Original WorkoutSession header and row layout. Values and mutations belong to the active authority.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {RefreshCw} from 'lucide-react';
import {UiClickable} from './ui-primitives.js';
import {loadHundredths,loadAtOrBelow,nextLoadAbove} from '../rewrite-engine/load-inventory.mjs';
export function OriginalSetHeader({targetMode, onToggle, unit, narrowSet, palette:C, disabled=false, expressive=false}){
    const target=targetMode === "target";
    if (expressive) return _jsxs("div", { className: "wpb-m3-set-header", children: [
        _jsx("span", { children: "Set" }),
        _jsxs(UiClickable, { onClick: onToggle, disabled, className: "wpb-m3-set-reference-toggle",
            "aria-label": target ? "Show previous workout values" : "Show prescribed targets",
            children: [target ? "Target" : "Last", _jsx(RefreshCw, { size: 12, "aria-hidden": true })] }),
        _jsx("span", { children: unit.toUpperCase() }),
        _jsx("span", { children: "Reps" })
    ] });
    return _jsxs("div", { className: "wpb-set-head", children: [_jsx("span", { className: "wpb-s956-width-30 wpb-s956-flex-0-0-30px", children: "SET" }), _jsxs(UiClickable, { onClick: onToggle, disabled, className: "wpb-target-toggle", "aria-label": targetMode === "target" ? "Show previous workout values" : "Show prescribed targets", style: { width: narrowSet ? 60 : 80, flex: narrowSet ? "0 0 60px" : "0 0 80px", textAlign: "left", background: "none", border: "none", padding: 0, margin: 0, cursor: "pointer", color: C.accentInk, fontSize: 11, fontWeight: 700, letterSpacing: .4, display: "flex", alignItems: "center", gap: 2, whiteSpace: "nowrap", overflow: "hidden" }, children: [targetMode === "target" ? "TARGET" : "LAST", _jsx(RefreshCw, { size: 9, strokeWidth: 3 })] }), _jsx("span", { className: "wpb-s956-flex-1 wpb-s956-textalign-center", children: unit.toUpperCase() }), _jsx("span", { className: "wpb-s956-flex-1 wpb-s956-textalign-center", children: "REPS" }), _jsx("span", { className: "wpb-s956-width-30 wpb-s956-flex-0-0-30px" })] });
}
export function OriginalSetControls({narrowSet,warm=false,sub=false,done=false,palette:C,className='',expressive=false,children}){
    if (expressive) return _jsx("div", { className, children });
    return _jsxs("div", { className: "wpb-set-controls"+(className?" "+className:""), style: { display: "flex", alignItems: "flex-start", flexWrap: "nowrap", gap: narrowSet ? 7 : 8, paddingTop: 2, paddingBottom: 2, paddingRight: 2, paddingLeft: sub ? 8 : 2, opacity: (warm || sub) && !done ? 0.85 : 1, borderLeft: sub ? `2px solid ${C.accentDim}` : "none" }, children });
}

// Original normal-mode effort choices; an exact numeric editor may accompany them.
export function OriginalEffortChoices({value,onChoose,palette:C,disabled=false,capped=true,expressive=false}){
    return _jsx("div", { className: expressive ? "wpb-m3-effort-choices" : "wpb-effort-scale wpb-s956-display-flex wpb-s956-gap-6 wpb-s960-flexwrap-nowrap", role: "group", "aria-label": "Reps in reserve", children: [0, 1, 2, 3, 4].map(v => {
                                                    const on = value === v;
                                                    return (_jsx(UiClickable, { type: "button", disabled, onClick: () => onChoose(v), className: expressive ? "" : "hit", title: v === 0 ? "Failure" : `${v} rep${v === 1 ? "" : "s"} in reserve`, "aria-label": v === 0 ? "Failure, no reps left" : `${v === 4 && capped ? "4 or more" : v} rep${v === 1 ? "" : "s"} left`, "aria-pressed": on, style: expressive ? undefined : { minWidth: 32, minHeight: 36, padding: "6px 8px", borderRadius: 12, border: `1px solid ${on ? C.muted : C.border}`, background: on ? C.cardHi : C.bg2, color: on ? C.text : C.muted, fontSize: 14, fontWeight: 700, cursor: "pointer" }, children: v === 4 && capped ? "4+" : v }, v));
                                                }) });
}

// Original WorkoutSession icon rail. Each authority supplies factual states and guarded callbacks.
export function OriginalWorkoutTools({tools,disabled=false}){
    return _jsx("div", { "data-noswipe": true, className: "wpb-hscroll wpb-workout-tools wpb-b965-layout-16", children: tools.filter(c => !c.hidden).map(c => (c.element || _jsx(UiClickable, { type: "button", onClick: c.on, disabled: disabled || !!c.disabled, className: "wpb-workout-tool", "aria-label": c.label, title: c.unavailableReason || c.label, "data-workout-tool": c.k, "aria-pressed": c.active === undefined ? undefined : !!c.active, "data-selected": c.active ? "true" : undefined, "data-has-note": c.hasNote ? "true" : undefined, children: _jsx(c.icon, { size: 19, "aria-hidden": true }) }, c.k))) });
}

// Draft-only controls: never submit the form or change an issued prescription.
// The browser number field owns validity and the explicit Log/Save action owns persistence.
export function OriginalRepDraftStepper({disabled=false}){
    const step=(event,direction)=>{
        const input=event.currentTarget.closest('form')?.elements.namedItem('reps');
        if(!input||input.disabled||input.readOnly||input.value===''||!input.validity.valid||!Number.isInteger(input.valueAsNumber))return;
        const next=input.valueAsNumber+direction;
        if(next<1||next>100)return;
        input.value=String(next);
        input.dispatchEvent(new Event('input',{bubbles:true}));
    };
    return _jsxs('div',{className:'wpb-m3-rep-stepper','aria-label':'Adjust draft repetitions',role:'group',children:[
        _jsx('span',{children:'Adjust reps'}),
        _jsx(UiClickable,{type:'button',disabled,onClick:e=>step(e,-1),'aria-label':'Decrease reps',children:'−'}),
        _jsx(UiClickable,{type:'button',disabled,onClick:e=>step(e,1),'aria-label':'Increase reps',children:'+'})
    ]});
}

// Verified stock is a read-only draft aid, never a prescription or actual.
// Strict adjacency also supports an explicitly typed off-stock value.
export function OriginalLoadDraftStepper({loads,disabled=false}){
    const step=(event,direction)=>{
        const input=event.currentTarget.closest('form')?.elements.namedItem('load');
        if(!input||input.disabled||input.readOnly||input.value===''||!input.validity.valid)return;
        const value=loadHundredths(input.valueAsNumber);
        if(value===null||!Array.isArray(loads)||!loads.length)return;
        const next=direction<0?loadAtOrBelow(loads,value-1):nextLoadAbove(loads,value);
        if(next===null)return;
        input.value=String(next/100);
        input.dispatchEvent(new Event('input',{bubbles:true}));
    };
    if(!Array.isArray(loads)||!loads.length)return null;
    return _jsxs('div',{className:'wpb-m3-rep-stepper','aria-label':'Adjust draft load using verified equipment stock',role:'group',children:[
        _jsx('span',{children:'Adjust load'}),
        _jsx(UiClickable,{type:'button',disabled,onClick:e=>step(e,-1),'aria-label':'Decrease load',children:'−'}),
        _jsx(UiClickable,{type:'button',disabled,onClick:e=>step(e,1),'aria-label':'Increase load',children:'+'})
    ]});
}
