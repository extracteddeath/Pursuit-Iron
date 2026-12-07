// Original WorkoutSession header and row layout. Values and mutations belong to the active authority.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {RefreshCw} from 'lucide-react';
import {UiClickable} from './ui-primitives.js';
export function OriginalSetHeader({targetMode, onToggle, unit, narrowSet, palette:C, disabled=false}){
    return _jsxs("div", { className: "wpb-set-head", children: [_jsx("span", { className: "wpb-s956-width-30 wpb-s956-flex-0-0-30px", children: "SET" }), _jsxs(UiClickable, { onClick: onToggle, disabled, className: "wpb-target-toggle", "aria-label": targetMode === "target" ? "Show previous workout values" : "Show prescribed targets", style: { width: narrowSet ? 60 : 80, flex: narrowSet ? "0 0 60px" : "0 0 80px", textAlign: "left", background: "none", border: "none", padding: 0, margin: 0, cursor: "pointer", color: C.accentInk, fontSize: 11, fontWeight: 700, letterSpacing: .4, display: "flex", alignItems: "center", gap: 2, whiteSpace: "nowrap", overflow: "hidden" }, children: [targetMode === "target" ? "TARGET" : "LAST", _jsx(RefreshCw, { size: 9, strokeWidth: 3 })] }), _jsx("span", { className: "wpb-s956-flex-1 wpb-s956-textalign-center", children: unit.toUpperCase() }), _jsx("span", { className: "wpb-s956-flex-1 wpb-s956-textalign-center", children: "REPS" }), _jsx("span", { className: "wpb-s956-width-30 wpb-s956-flex-0-0-30px" })] });
}
export function OriginalSetControls({narrowSet,warm=false,sub=false,done=false,palette:C,className='',children}){
    return _jsxs("div", { className: "wpb-set-controls"+(className?" "+className:""), style: { display: "flex", alignItems: "flex-start", flexWrap: "nowrap", gap: narrowSet ? 7 : 8, paddingTop: 2, paddingBottom: 2, paddingRight: 2, paddingLeft: sub ? 8 : 2, opacity: (warm || sub) && !done ? 0.85 : 1, borderLeft: sub ? `2px solid ${C.accentDim}` : "none" }, children });
}

// Original normal-mode effort choices; an exact numeric editor may accompany them.
export function OriginalEffortChoices({value,onChoose,palette:C,disabled=false,capped=true}){
    return _jsx("div", { className: "wpb-effort-scale wpb-s956-display-flex wpb-s956-gap-6 wpb-s960-flexwrap-nowrap", children: [0, 1, 2, 3, 4].map(v => {
                                                    const on = value === v;
                                                    return (_jsx(UiClickable, { type: "button", disabled, onClick: () => onChoose(v), className: "hit", title: v === 0 ? "Failure" : `${v} rep${v === 1 ? "" : "s"} in reserve`, "aria-label": v === 0 ? "Failure, no reps left" : `${v === 4 && capped ? "4 or more" : v} rep${v === 1 ? "" : "s"} left`, "aria-pressed": on, style: { minWidth: 32, minHeight: 36, padding: "6px 8px", borderRadius: 12, border: `1px solid ${on ? C.muted : C.border}`, background: on ? C.cardHi : C.bg2, color: on ? C.text : C.muted, fontSize: 14, fontWeight: 700, cursor: "pointer" }, children: v === 4 && capped ? "4+" : v }, v));
                                                }) });
}

// Original WorkoutSession icon rail. Each authority supplies factual states and guarded callbacks.
export function OriginalWorkoutTools({tools,disabled=false}){
    return _jsx("div", { "data-noswipe": true, className: "wpb-hscroll wpb-workout-tools wpb-b965-layout-16", children: tools.filter(c => !c.hidden).map(c => (c.element || _jsx(UiClickable, { type: "button", onClick: c.on, disabled: disabled || !!c.disabled, className: "wpb-workout-tool", "aria-label": c.label, title: c.unavailableReason || c.label, "data-workout-tool": c.k, "aria-pressed": c.active === undefined ? undefined : !!c.active, "data-selected": c.active ? "true" : undefined, "data-has-note": c.hasNote ? "true" : undefined, children: _jsx(c.icon, { size: 19, "aria-hidden": true }) }, c.k))) });
}
