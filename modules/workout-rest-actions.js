// Original App.js rest actions. Only expose commands provided by the active training authority.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {RefreshCw,Play,Pause,SkipForward} from 'lucide-react';
import {UiClickable} from './ui-primitives.js';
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
