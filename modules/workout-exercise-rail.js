// Original workout navigation presentation: the caller provides factual set counts and exercise names.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {useRef,useLayoutEffect} from 'react';
import {Check,X,Play,Clock,Minimize2,Maximize2,MoreHorizontal,CheckCircle2} from 'lucide-react';
import {UiClickable} from './ui-primitives.js';
import {workoutNavLabel} from './workout-nav-labels.js';
import {navigateChoiceRow} from './ui-choice-navigation.js';
// Reveal a single button inside its rail; never scroll the workout page itself.
function revealExerciseInRail(list, active) {
    if (!list?.isConnected || !active?.isConnected) return;
    const a = active.getBoundingClientRect(), r = list.getBoundingClientRect();
    if (a.left < r.left + 4) list.scrollLeft -= r.left + 4 - a.left;
    else if (a.right > r.right - 4) list.scrollLeft += a.right - r.right + 4;
}

export function WorkoutExerciseRail({ data, exIdx, onSelect, disabled = false }) {
    const rail = useRef(null);
    useLayoutEffect(() => {
        const list = rail.current, active = list?.querySelector('[aria-current="step"]');
        if (!list || !active) return;
        // Selection changes and responsive reflow both need to reveal the
        // current exercise, without scrolling the surrounding workout page.
        const reveal = () => revealExerciseInRail(list, active);
        reveal();
        if (typeof ResizeObserver !== 'function') {
            window.addEventListener('resize', reveal);
            return () => window.removeEventListener('resize', reveal);
        }
        const observer = new ResizeObserver(reveal);
        observer.observe(list);
        observer.observe(active);
        return () => observer.disconnect();
    }, [exIdx, data.length]);
    return _jsx("nav", { ref: rail, className: "wpb-hscroll wpb-ex-nav", "aria-label": "Workout exercises",
        onKeyDown: event => navigateChoiceRow(event, onSelect),
        onFocus: event => {
            const focused = event.target?.closest?.('.wpb-ex-nav-step');
            if (focused) revealExerciseInRail(rail.current, focused);
        },
        children: data.map((row, i) => {
        const work = row.workingSets, done = row.completedSets;
        const complete = work > 0 && done === work, active = i === exIdx;
        const name = row.name || "Exercise";
        return _jsxs(UiClickable, { type: "button", disabled, onClick: () => onSelect(i),
            className: "hit wpb-ex-nav-step", "data-active": active ? "1" : "0", "data-complete": complete ? "1" : "0",
            "aria-current": active ? "step" : undefined,
            "aria-label": `${name} · exercise ${i + 1} of ${data.length} · ${done} of ${work} working sets completed`,
            title: name, children: [complete && _jsx(Check, { size: 14, "aria-hidden": true }),
                _jsx("span", { className: "wpb-ex-nav-name", children: workoutNavLabel(name) }),
                _jsxs("span", { className: "mono wpb-ex-nav-count", children: [done, "/", work] })] }, `${row.id}:${i}`);
    }) });
}

// Actual production 1111 WorkoutSession lineup, with only its factual inputs and selection callback injected.
export function OriginalWorkoutLineup({data,exIdx,doneSets,totalSets,onSelect,disabled=false}) {
    return _jsxs("aside", { className: "wpb-workout-side", "aria-label": "Workout exercise overview", "data-noswipe": true, children: [_jsxs("div", { className: "wpb-workout-side-heading", children: [_jsx("span", { children: "Session lineup" }), _jsxs("span", { className: "wpb-workout-side-total", children: [doneSets, " / ", totalSets, " sets"] })] }), _jsx("div", { className: "wpb-workout-side-list", children: data.map((item, i) => { const work = item.workingSets; const finished = item.completedSets; return (_jsxs(UiClickable, { type: "button", disabled, onClick: () => onSelect(i), className: "wpb-workout-side-item", "aria-current": i === exIdx ? "step" : undefined, "aria-label": `${item.name || "Exercise"}, ${finished} of ${work} working sets completed`, children: [_jsx("span", { className: "wpb-workout-side-index", children: finished > 0 && finished === work ? _jsx(Check, { size: 16 }) : i + 1 }), _jsxs("span", { className: "wpb-workout-side-copy", children: [_jsx("span", { className: "wpb-workout-side-name", children: item.name || "Exercise" }), _jsxs("span", { className: "wpb-workout-side-count", children: [finished, " / ", work, " sets"] })] })] }, `${item.id}:${i}`)); }) })] });
}


// Production 1111 header action row. Both callers supply the original
// callbacks. A canonical elapsed-since-issue projection is read-only until
// the rewrite has a separately reviewed pause/reset session-clock contract.
export function OriginalWorkoutHeaderActions({focus,narrowSet,runPaused=false,formattedTime,onLeave,onFocus,onOptions,onFinish,
    timerProps=null,elapsedProps=null,busy=false,finishDisabled=false,optionsOpen,rewritten=false}) {
    const focusLabel=rewritten?(focus?"Exit focus mode":"Focus mode"):(focus?"Exit focused mode":"Focused mode");
    const timerChildren=[runPaused?_jsx(Play,{size:13,className:"wpb-icon-no-shrink"}):_jsx(Clock,{size:14,className:"wpb-icon-no-shrink"})," ",
        _jsx("span",{className:"mono wpb-workout-timer-value",children:formattedTime})];
    return _jsxs("div",{className:"wpb-s956-display-flex wpb-s956-alignitems-center wpb-s956-gap-8 wpb-s956-minwidth-0","data-original-workout-actions":true,children:[
        _jsx(UiClickable,{onClick:onLeave,disabled:busy,"aria-label":"Leave workout",className:"hit wpb-workout-close",children:_jsx(X,{size:23})}),
        timerProps?_jsxs(UiClickable,{...timerProps,"aria-label":runPaused?"Resume workout timer":"Pause workout timer",
            "aria-description":"Long press to reset timer",title:`${runPaused?"Resume":"Pause"} workout timer · hold to reset`,
            className:"pressable wpb-workout-timer","data-paused":runPaused?"true":"false",children:timerChildren}):
            _jsxs("span",{...elapsedProps,className:"wpb-workout-timer wpb-rewrite-readonly-session-clock",children:timerChildren}),
        _jsx("div",{className:"wpb-b962-layout-07"}),
        _jsxs("div",{className:"wpb-workout-actions wpb-s956-display-flex wpb-s956-alignitems-center wpb-s956-gap-6 wpb-s956-flexshrink-0",children:[
            _jsxs(UiClickable,{"aria-label":focusLabel,onClick:onFocus,disabled:busy,className:"hit wpb-workout-header-action",title:focusLabel,
                "data-focus":focus?"1":"0","aria-pressed":rewritten?!!focus:undefined,children:[focus?_jsx(Minimize2,{size:18}):_jsx(Maximize2,{size:18}),
                    rewritten&&_jsx("span",{className:"wpb-m3-visually-hidden",children:focusLabel})]}),
            _jsx(UiClickable,{onClick:onOptions,disabled:busy,className:"hit wpb-workout-header-action",title:"Workout options","aria-label":"Workout options",
                "aria-expanded":optionsOpen,children:_jsx(MoreHorizontal,{size:20})}),
            _jsxs(UiClickable,{onClick:onFinish,disabled:busy||finishDisabled,"aria-label":"Finish workout",className:"hit wpb-workout-finish wpb-workout-header-action",
                "data-compact":narrowSet?"true":"false",children:[_jsx(CheckCircle2,{size:narrowSet?20:17,className:"wpb-icon-no-shrink"}),
                    rewritten?_jsxs("span",{className:"wpb-rewrite-header-finish-label",children:["Finish",_jsx("span",{className:"wpb-m3-visually-hidden",children:" workout"})]}):narrowSet?null:" Finish"]})
        ]})
    ]});
}
