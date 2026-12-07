// Original workout navigation presentation: the caller provides factual set counts and exercise names.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {useRef,useLayoutEffect} from 'react';
import {Check,ChevronLeft,ChevronRight} from 'lucide-react';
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



// Original Previous/Next anatomy, with caller-owned issued-slot selection.
// Browsing never completes, skips or reorders a prescribed set.
export function WorkoutExerciseFooter({data,exIdx,onSelect,disabled=false}) {
    const next=data[exIdx+1];
    return _jsxs('nav',{className:'wpb-m3-workout-footer','aria-label':'Browse workout exercises',children:[
        _jsx(UiClickable,{type:'button',className:'wpb-m3-workout-footer-back','aria-label':'Previous exercise',disabled:disabled||exIdx<=0,onClick:()=>onSelect(exIdx-1),children:_jsx(ChevronLeft,{size:22,'aria-hidden':true})}),
        _jsxs(UiClickable,{type:'button',className:'wpb-m3-workout-footer-next','aria-label':next?'Next exercise: '+next.name:'Last exercise',disabled:disabled||!next,onClick:()=>onSelect(exIdx+1),children:[_jsx('span',{children:next?'Next · '+next.name:'Last exercise'}),next&&_jsx(ChevronRight,{size:20,'aria-hidden':true})]})
    ]});
}
