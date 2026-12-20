// Original App.js rest actions. Only expose commands provided by the active training authority.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {RefreshCw,Play,Pause,SkipForward,Timer} from 'lucide-react';
import {UiClickable,UiSummary} from './ui-primitives.js';
export function WorkoutRestActions({ paused=false, onBump, onReset, onPause, onSkip, disabled=false }) {
    const action = (label, onClick, children) => _jsx(UiClickable, { type: "button", disabled, onClick,
        "aria-label": label, className: "hit wpb-rest-action", children });
    return _jsxs("div", { className: "wpb-rest-actions wpb-s956-display-flex wpb-s956-gap-6 wpb-s956-flexshrink-0", children: [
        onBump && action("Reduce rest by 15 seconds", () => onBump(-15), "-15"),
        onBump && action("Add 15 seconds to rest", () => onBump(15), "+15"),
        onReset && action("Restart rest", onReset, _jsx(RefreshCw, { size: 15 })),
        onPause && action(paused ? "Resume rest" : "Pause rest", onPause, _jsx(paused ? Play : Pause, { size: 15 })),
        onSkip && action("Skip rest", onSkip, _jsx(SkipForward, { size: 15 }))
    ] });
}

// Extracted from production 1111 WorkoutSession: shared visual owner only.
// Callers supply exact clock values and guarded commands; no clock, engine, or storage here.
export function OriginalRestCard({rest,restMax,paused=false,focus=false,keyboardOpen=false,narrowSet=false,palette:C,formattedTime,onBump,onReset,onPause,onSkip,disabled=false,exactCountdown=false,compactControls=false,children}) {
    const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
    return _jsxs("div", { "data-rest-card": true, className: "wpb-rest-card" + (exactCountdown ? " wpb-rewrite-rest-card" : ""), "data-paused": paused ? "true" : "false", "data-ending": !paused && rest <= 10 ? "true" : "false", role: "timer", "aria-live": "off", "aria-label": paused ? `Rest paused at ${formattedTime}` : `${formattedTime} rest remaining`, children: [_jsxs("div", { className: "wpb-rest-top wpb-s956-display-flex wpb-s956-alignitems-center wpb-s956-gap-6", children: [_jsxs("span", { className: "wpb-rest-ring", "aria-hidden": true, children: [
                                _jsxs("svg", { viewBox: "0 0 36 36", children: [
                                    _jsx("circle", { className: "wpb-rest-ring-track", cx: 18, cy: 18, r: 15, fill: "none", strokeWidth: 3 }),
                                    _jsx("circle", { cx: 18, cy: 18, r: 15, fill: "none", stroke: "currentColor", strokeWidth: 3, pathLength: 100,
                                        strokeDasharray: 100, strokeDashoffset: 100 - (restMax ? clamp(rest / restMax, 0, 1) * 100 : 0), strokeLinecap: "round" })] }),
                                _jsx(paused ? Pause : Timer, { size: 15 })] }), _jsxs("div", { className: "wpb-layout-grow-min", children: [_jsx("div", { style: { fontSize: focus ? 13 : 11, color: paused ? C.warn : C.muted, fontWeight: 700, letterSpacing: focus ? 1.2 : 0 }, children: paused ? "REST PAUSED" : rest <= 10 ? "NEXT SET SOON" : "REST" }), _jsx("div", { className: "mono", style: { fontSize: focus && !keyboardOpen ? (narrowSet ? 34 : 46) : 21, fontWeight: focus ? 800 : 700, color: paused ? C.warn : focus ? C.accentInk : C.text, lineHeight: 1 }, children: formattedTime })] }), _jsx(WorkoutRestActions, { paused, onBump, onReset, onPause, onSkip, disabled }),
        compactControls && _jsxs("div", { className: "wpb-compact-rest-controls", children: [
            onBump && _jsx(UiClickable, { type: "button", disabled, onClick: () => onBump(-15), "aria-label": "Reduce rest by 15 seconds", children: "-15" }),
            onBump && _jsx(UiClickable, { type: "button", disabled, onClick: () => onBump(15), "aria-label": "Add 15 seconds to rest", children: "+15" }),
            _jsxs("details", { className: "wpb-compact-rest-more", children: [
                _jsx(UiSummary, { children: "Rest options" }),
                _jsxs("div", { children: [
                    onReset && _jsx(UiClickable, { type: "button", disabled, onClick: onReset, children: "Restart rest" }),
                    onPause && _jsx(UiClickable, { type: "button", disabled, onClick: onPause, children: paused ? "Resume rest" : "Pause rest" }),
                    onSkip && _jsx(UiClickable, { type: "button", disabled, onClick: onSkip, children: "Skip rest" })
                ] })
            ] })
        ] })] }), _jsx("div", { role: "progressbar", "aria-label": "Rest remaining", "aria-valuemin": 0, "aria-valuemax": restMax || 0, "aria-valuenow": clamp(rest, 0, restMax || 0), "aria-valuetext": `${formattedTime} remaining`, style: { height: 4, borderRadius: 999, background: C.bg2, overflow: "hidden", marginTop: 8 }, children: _jsx("div", { className: "wpb-bar", style: { background: paused ? C.warn : C.accent, transition: paused ? "none" : "transform 1s linear", transform: `translateX(-${100 - (restMax ? Math.min(100, (rest / restMax) * 100) : 0)}%)` } }) }), exactCountdown && _jsx("span", { "data-rest-timer": true, className: "wpb-rewrite-rest-exact", "aria-hidden": true, children: rest + " seconds remaining" + (paused ? " · Paused" : "") }), children] });
}
