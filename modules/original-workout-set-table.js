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
