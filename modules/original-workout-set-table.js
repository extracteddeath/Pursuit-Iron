// Original WorkoutSession header and row layout. Values and mutations belong to the active authority.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {useRef,useEffect} from 'react';
import {RefreshCw} from 'lucide-react';
import {UiClickable} from './ui-primitives.js';
import {navigateChoiceRow} from './ui-choice-navigation.js';

// Actual incumbent hold-repeat behavior, shared by both routes.
export function useHoldRepeat(fn, { first = 420, fast = 70, slow = 170, rampAfter = 6 } = {}) {
    const timer = useRef(null);
    const latest = useRef(fn);
    latest.current = fn;
    const stop = () => { if (timer.current) {
        clearTimeout(timer.current);
        clearInterval(timer.current);
        timer.current = null;
    } };
    useEffect(() => {
        const hidden = () => { if (document.visibilityState === "hidden")
            stop(); };
        window.addEventListener("blur", stop);
        document.addEventListener("visibilitychange", hidden);
        return () => { stop(); window.removeEventListener("blur", stop); document.removeEventListener("visibilitychange", hidden); };
    }, []);
    const start = (ev) => {
        if (ev.button != null && ev.button !== 0)
            return; // ignore right/middle click
        stop();
        latest.current();
        try {
            ev.currentTarget.setPointerCapture?.(ev.pointerId);
        }
        catch { }
        let count = 0;
        timer.current = setTimeout(() => {
            timer.current = setInterval(() => {
                count += 1;
                latest.current();
                if (count === rampAfter) { // speed up once it's clearly a hold
                    clearInterval(timer.current);
                    timer.current = setInterval(() => latest.current(), fast);
                }
            }, slow);
        }, first);
    };
    return {
        onPointerDown: start,
        onPointerUp: stop,
        onPointerCancel: stop,
        onLostPointerCapture: stop,
        onPointerLeave: stop,
        onContextMenu: (e) => e.preventDefault(), // long-press otherwise opens the OS menu
        style: { touchAction: "manipulation", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }
    };
}

export function OriginalActualStepButton({label,glyph,disabled,onStep}){
    const ref=useRef(null);
    const step=()=>{const el=ref.current;if(el?.isConnected&&!el.disabled&&!el.closest('[hidden]'))onStep(el);};
    const hold=useHoldRepeat(step);
    return _jsx(UiClickable,{...hold,ref,type:'button',disabled,'aria-label':label,className:'wpb-m3-actual-step',onClick:e=>{if(e.detail===0)step();},children:glyph});
}

// Actual incumbent numeric input behavior, without legacy training dependencies.
export function selectNumericInput(event) {
    const input = event.currentTarget;
    if (!input.readOnly && !input.disabled)
        input.select();
}

/** Dismiss a numeric editor's native selection when tapping a non-editor
 * workout control. Do not prevent the gesture, alter values, or intercept
 * intentional selection and keyboard navigation inside text fields. */
export function dismissWorkoutNumericSelection(event) {
    const root = event.currentTarget;
    const input = root?.ownerDocument?.activeElement;
    const numeric = 'input[inputmode="decimal"],input[inputmode="numeric"]';
    if (!input?.matches?.(numeric) || !root.contains(input)) return;
    if (event.target?.closest?.('input,textarea,select,[contenteditable]')) return;
    if (typeof input.selectionEnd === 'number')
        input.setSelectionRange(input.selectionEnd,input.selectionEnd);
    input.blur();
}

export function workoutNumericEnter(event, nextLabel, rowSelector='[data-testid^="set-"]') {
    if (event.key !== "Enter" || event.isComposing || event.nativeEvent?.isComposing ||
        event.nativeEvent?.keyCode === 229 || event.currentTarget.readOnly || event.currentTarget.disabled)
        return;
    const target = nextLabel && event.currentTarget.closest(rowSelector)
        ?.querySelector(`input[aria-label="${nextLabel}"]`);
    event.preventDefault();
    if (target && !target.readOnly && !target.disabled) {
        target.focus();
        target.select();
    } else {
        event.currentTarget.blur();
    }
}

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
export function OriginalEffortChoices({value,onChoose,palette:C,disabled=false,capped=true,expressive=false,includeUnknown=false,unknownSelected=false}){
    return _jsx("div", { className: expressive ? "wpb-m3-effort-choices" : "wpb-effort-scale wpb-s956-display-flex wpb-s956-gap-6 wpb-s960-flexwrap-nowrap", role: "group", "aria-label": "Reps in reserve", onKeyDown: expressive ? event => navigateChoiceRow(event,i=>onChoose(includeUnknown&&i===5?null:i)) : undefined, children: (includeUnknown?[0,1,2,3,4,null]:[0,1,2,3,4]).map(v => {
                                                    const on = v===null?unknownSelected:value === v;
                                                    return (_jsx(UiClickable, { type: "button", disabled, onClick: () => onChoose(v), className: expressive ? "" : "hit", title: v===null?"Unknown effort":v === 0 ? "Failure" : `${v} rep${v === 1 ? "" : "s"} in reserve`, "aria-label": v===null?"Unknown effort":v === 0 ? "Failure, no reps left" : `${v === 4 && capped ? "4 or more" : v} rep${v === 1 ? "" : "s"} left`, "aria-pressed": on, style: expressive ? undefined : { minWidth: 32, minHeight: 36, padding: "6px 8px", borderRadius: 12, border: `1px solid ${on ? C.muted : C.border}`, background: on ? C.cardHi : C.bg2, color: on ? C.text : C.muted, fontSize: 14, fontWeight: 700, cursor: "pointer" }, children: v===null?"?":v === 4 && capped ? "4+" : v }, v===null?'unknown':v));
                                                }) });
}

// Original WorkoutSession icon rail. Each authority supplies factual states and guarded callbacks.
export function OriginalWorkoutTools({tools,disabled=false,labeled=false}){
    return _jsx("div", { "data-noswipe": true, className: "wpb-hscroll wpb-workout-tools wpb-b965-layout-16"+(labeled?" wpb-m3-labeled-tools":""), "aria-label":labeled?"Exercise tools":undefined, role:labeled?"group":undefined, children: tools.filter(c => !c.hidden).map(c => (c.element || _jsx(UiClickable, { type: "button", onClick: c.on, disabled: disabled || !!c.disabled, className: "wpb-workout-tool", "aria-label": c.label, title: c.unavailableReason || c.label, "data-workout-tool": c.k, "aria-pressed": c.active === undefined ? undefined : !!c.active, "data-selected": c.active ? "true" : undefined, "data-has-note": c.hasNote ? "true" : undefined, children: labeled?[_jsx(c.icon,{size:18,"aria-hidden":true}, "icon"),_jsx("span",{className:"wpb-m3-tool-label",children:c.shortLabel??c.label},"label")]:_jsx(c.icon, { size: 19, "aria-hidden": true }) }, c.k))) });
}
