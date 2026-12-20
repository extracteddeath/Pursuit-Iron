// Original App.js PlanView (production build 1109) extracted as the canonical Plan frontend.
// Engine-specific projections and revision-bound commands are injected; no engine or store imports.
import {jsx as _jsx,jsxs as _jsxs,Fragment as _Fragment} from 'react/jsx-runtime';
import {useState,useEffect,useRef} from 'react';
import {InfoCard} from './ui-disclosure.js';
import {OriginalVolumeMeter} from './program-volume-meter.js';
import {Minus,Check,ChevronRight,Layers,ChevronDown,Pencil,Activity,BarChart3} from 'lucide-react';
import {UiCard,UiWavyRing,UiTag,UiAction,UiRootHeader,UiClickable,UiChoice,UiBanner,UiSection,UiSectionTitle,UiStatTile,UiWavyProgress} from './ui-primitives.js';
export function OriginalPlanView({ programs = null, program, plan, savedBlockPhase = null, blockNavigation = null, readOnly = false, navigationMemory, onCurrentWeekAdvance, onOpenDay, onOpenProgram, onBack = null, onSwitchProgram, projection, selectedWeek = null, onPickWeek = null, embedded = false, parentScroll = null, busy = false, renderSessionActions = null, taskFirstSessionSummary = false }) {
    /* The first visit opens the current week. Later visits restore the week being browsed rather
       than making Back or a tab switch feel like starting the plan again. */
    const remembered = navigationMemory?.[program?.id];
    const [internalWeek, setOpenWeek] = useState(() => {
        if (remembered && remembered.openWeek === remembered.currentWeek)
            return plan?.currentWeek ?? null;
        return remembered && (remembered.openWeek === null || plan?.weeks.some(w => w.week === remembered.openWeek))
            ? remembered.openWeek : plan?.currentWeek ?? null;
    });
    const openWeek = selectedWeek ?? internalWeek;
    const [volOpen, setVolOpen] = useState(remembered?.volOpen ?? true);
    // Browsing context belongs to this program for the current app visit. It never enters training
    // storage, and changing the active program cannot inherit another program's selected week.
    useEffect(() => {
        // Follow a newly due week when the lifter was viewing the current one. Deliberate browsing
        // of another week keeps its place, while finishing the current week reveals the next action.
        if (remembered && remembered.currentWeek !== plan?.currentWeek && remembered.openWeek === remembered.currentWeek) {
            if (onPickWeek) onPickWeek(plan.currentWeek); else setOpenWeek(plan.currentWeek);
            onCurrentWeekAdvance?.();
        }
        if (navigationMemory && program?.id)
            navigationMemory[program.id] = { currentWeek: plan?.currentWeek, openWeek, volOpen };
    }, [navigationMemory, program?.id, plan?.currentWeek, onCurrentWeekAdvance, openWeek, volOpen]);
    const ownScroll = useRef(null);
    const scrollRoot = parentScroll ?? ownScroll;
    const pickedWeek = useRef(null);
    useEffect(() => {
        const root = scrollRoot.current;
        const picker = root?.querySelector('[data-plan-week-picker]');
        const selected = picker?.querySelector('[aria-pressed="true"]');
        if (picker && selected)
            picker.scrollLeft = selected.offsetLeft - (picker.clientWidth - selected.offsetWidth) / 2;
        const requested = pickedWeek.current;
        pickedWeek.current = null;
        if (!requested || requested !== openWeek || !picker)
            return;
        const frame = requestAnimationFrame(() => {
            const row = root.querySelector(`[data-plan-week="${requested}"]`);
            if (!row)
                return;
            const top = root.scrollTop + row.getBoundingClientRect().top - root.getBoundingClientRect().top - picker.offsetHeight - 8;
            root.scrollTo({ top: Math.max(0, top), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        });
        return () => cancelAnimationFrame(frame);
    }, [openWeek, program?.id]);
    const pickWeek = week => {
        const next = week;
        pickedWeek.current = next;
        if (onPickWeek) onPickWeek(next); else setOpenWeek(next);
    };
    if (!program || !plan)
        return null;
    const BADGE = {
        now: { label: "Now" },
        next: { label: "Next" },
        past: null, todo: null
    };
    const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}m` : `${m}m`);
    const phaseOf = w => plan.phases.find(ph => ph.key === w.phaseKey) || null;
    // A week chip says what is DIFFERENT about the week; identical set/time totals said nothing.
    const chipCaption = w => w.status === "now" ? "Now" : w.total && w.done >= w.total ? "Done" : w.isDeload ? "Deload" : "";
    const featuredWeek = plan.weeks.find(w => w.week === (openWeek || plan.currentWeek)) || plan.weeks[0];
    // One week-card renderer serves both the featured selection and chronological archive.
    const restLabel = sec => sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : `${sec}s`;
    // B1091: the native Plan — a quiet week line, then one card per session. The next session opens
    // to its exercise list (sets × reps @RIR and rest) so the week reads without leaving the tab.
    const renderWeekCard = w => {
        const badge = BADGE[w.status];
        const phase = phaseOf(w)?.label;
        return (_jsxs(UiCard, { className: "wpb-plan-week-card" + (w.week === featuredWeek?.week ? " wpb-plan-featured-week" : ""), "data-plan-week": w.week, "data-current-week": w.current ? "true" : "false", "data-week-status": w.status, children: [
            _jsxs("div", { className: "wpb-plan-week-head", children: [
                _jsxs("span", { className: "mono wpb-plan-week-count", "data-complete": w.total && w.done >= w.total ? "true" : "false", children: [_jsx(UiWavyRing, { value: w.total ? (w.done / w.total) * 100 : 0, "aria-hidden": true }), _jsxs("span", { className: "wpb-plan-week-count-value", children: [w.done, "/", w.total] })] }),
                _jsxs("span", { className: "wpb-plan-week-copy", children: [
                    _jsxs("span", { className: "wpb-plan-week-name", children: [_jsxs("span", { children: ["Week ", w.week] }), badge && _jsx(UiTag, { className: "wpb-plan-week-badge", tone: w.status === "now" ? "accent" : "neutral", children: badge.label }), w.isDeload && _jsx(UiTag, { className: "wpb-plan-week-badge", children: "Deload" })] }),
                    _jsxs("span", { className: "mono wpb-plan-week-meta", children: [phase ? `${phase} \u00B7 ` : "", w.sets, " sets \u00B7 ", Number.isFinite(w.minutes) ? fmtMin(w.minutes) : "Time not estimated"] })] })] }),
            _jsx("div", { className: "wpb-plan-session-list", role: "group", "aria-label": `Week ${w.week} sessions`, children: w.days.map((d, di) => {
                const isNext = !!plan.upNext && plan.upNext.week === w.week && plan.upNext.dayId === d.dayId;
                const {day, rows, parts} = projection.session(program,w,d,isNext);
                return (_jsxs("div", { className: "wpb-plan-session", "data-plan-session": d.dayId, "data-upnext": isNext ? "true" : "false", "data-done": d.done ? "true" : "false", "data-skipped": d.skipped ? "true" : "false", children: [
                    _jsxs(UiAction, { variant: "row", disabled: busy, onClick: () => onOpenDay && onOpenDay(d.dayId, w.week), className: "pressable wpb-plan-session-link", "data-next": isNext ? "true" : "false", "aria-label": `${d.label}, week ${w.week}${d.skipped ? ", skipped" : d.done ? ", done" : ""}`, children: [
                        _jsx("span", { className: "wpb-plan-session-mark", "aria-hidden": true, children: d.skipped ? _jsx(Minus, { size: 16 }) : d.done ? _jsx(Check, { size: 16, strokeWidth: 2.6 }) : di + 1 }),
                        _jsxs("span", { className: "wpb-plan-session-copy", children: [
                            _jsxs("span", { className: "wpb-plan-session-title", children: [_jsx("span", { className: "wpb-plan-session-name", "aria-label": d.label, children: projection.dayName(d.label, program) }), isNext && _jsx(UiTag, { className: "wpb-plan-week-badge", tone: "accent", children: "Next" }), d.skipped && _jsx("span", { className: "wpb-plan-skipped", children: "Skipped" })] }),
                            taskFirstSessionSummary ? _jsxs("span", { className: "wpb-plan-session-task-summary", "data-plan-task-summary": true, children: [
                                _jsx("span", { className: "mono wpb-plan-session-dose-summary", children: [`${d.sets} sets`, Number.isFinite(d.minutes) ? `~${d.minutes} min` : ""].filter(Boolean).join(" · ") }),
                                d.lead && _jsx("span", { className: "wpb-plan-session-lead", children: `${d.lead}${d.exCount > 1 ? ` +${d.exCount - 1}` : ""}` })
                            ] }) : _jsx("span", { className: "mono wpb-plan-session-meta", children: [d.lead ? `${d.lead}${d.exCount > 1 ? ` +${d.exCount - 1}` : ""}` : "", `${d.sets} sets`, Number.isFinite(d.minutes) ? `~${d.minutes} min` : ""].filter(Boolean).join(" \u00B7 ") }),
                            parts.length > 0 && !isNext && _jsx("span", { className: "wpb-plan-session-meta", children: parts.join(" \u00B7 ") })] }),
                        d.done || d.skipped ? _jsx("span", { className: "wpb-plan-session-state", children: d.skipped ? "Skipped" : "Done" }) : _jsx(ChevronRight, { size: 18, className: "wpb-icon-no-shrink", "aria-hidden": true })] }),
                    isNext && parts.length > 0 && _jsx("p", { className: "wpb-plan-session-trains", children: `Trains ${parts.join(", ").toLowerCase()}` }),
                    rows.length > 0 && _jsx("ul", { className: "wpb-plan-session-exercises", "aria-label": `${projection.dayName(d.label, program)} exercises`, children: rows.map(row => _jsxs("li", { children: [
                        _jsxs("span", { className: "wpb-plan-ex-copy", children: [_jsx("span", { className: "wpb-plan-ex-name", children: row.ex.name }), _jsx("span", { className: "wpb-plan-ex-meta", children: [row.slot === day.primaryIndex ? "Key lift" : "", row.cell.rest ? `rest ${restLabel(row.cell.rest)}` : ""].filter(Boolean).join(" \u00B7 ") })] }),
                        _jsx("span", { className: "mono wpb-plan-ex-dose", children: `${row.cell.sets} \u00D7 ${row.cell.range || row.cell.reps}${row.cell.rir != null && row.cell.rir !== "" ? ` @${row.cell.rir}` : ""}` })] }, `${row.id}:${row.slot}`)) }),
                    renderSessionActions?.(w,d)] }, di));
            }) })] }, w.week));
    };
    return (_jsxs("div", { className: embedded ? "wpb-plan wpb-original-plan-embedded" : "wpb-page-shell wpb-plan", "data-displayed-program-id":program.id,"data-program-preview":readOnly, children: [
        !embedded && (onBack ? _jsx(UiRootHeader, { title: "Plan", onBack }) : _jsx(UiRootHeader, { title: "Plan" })),
        _jsxs("div", { ref: embedded ? undefined : scrollRoot, className: embedded ? "wpb-plan-view" : "wpb-scroll wpb-plan-view", children: [
            _jsxs("div", { className: "wpb-plan-context", children: [_jsxs("div", { className: "wpb-plan-program-row", children: [_jsx("span", { className: "wpb-plan-program-icon", "aria-hidden": true, children: _jsx(Layers, { size: 22 }) }), onSwitchProgram ? _jsxs(UiClickable, { type: "button", className: "wpb-plan-program-switch", disabled: busy, onClick: onSwitchProgram, "aria-label": `Program: ${program.name}. Switch or manage programs`, children: [_jsx("h2", { className: "wpb-plan-title", children: projection.title(program.name) }), _jsx(ChevronDown, { size: 20, "aria-hidden": true })] }) : _jsx("h2", { className: "wpb-plan-title", children: projection.title(program.name) })] }), onOpenProgram && _jsx("div", { className: "wpb-plan-actions", children: _jsxs(UiAction, { variant: "tonal", disabled: busy, "data-rewrite-destination": "Program",
                onClick: () => onOpenProgram(openWeek || plan.currentWeek), className: "wpb-plan-open-program", "aria-label": "Open full program",
                children: [_jsx(Pencil, { size: 16, "aria-hidden": true }), "Edit program"] }) }),
                blockNavigation, readOnly && _jsx("p", { className: "wpb-plan-preview-notice", children: "Preview only — your active training is unchanged. Use Switch program to return to current training." })] }), // B1097: the week picker sticks only while its week is on screen; it lets go before the
                // schedule overview and program list, which do not depend on the selected week.
                _jsxs("div", { className: "wpb-plan-week-scope", children: [plan.totalWeeks > 1 && (_jsx("div", { className: "wpb-hscroll wpb-choice-rail wpb-plan-week-picker", "data-plan-week-picker": true, children: plan.weeks.map(w => {
                    const on = featuredWeek?.week === w.week;
                    return (_jsx(UiChoice, { selected: on, disabled: busy, kind: "summary", onClick: () => pickWeek(w.week), className: "wpb-plan-week-chip", "aria-label": `Week ${w.week}`, "aria-description": w.total ? `${w.done} of ${w.total} sessions done` : undefined,
                        // B1047: the same per-session dots as the program editor's week chips.
                        "data-week-status": w.status, label: `W${w.week}`, caption: chipCaption(w) }, w.week));
                }) })), (() => {
                const wi = projection.weekIntent(program, featuredWeek?.week || plan.currentWeek, savedBlockPhase);
                if (!wi)
                    return null;
                // B1097: the phase's coaching note is the shared Compose banner, not a bare text block.
                return _jsx(UiBanner, { "data-week-intent": wi.label, className: "wpb-plan-phase-guidance", icon: Activity, title: wi.label, children: wi.detail });
            })(), featuredWeek && _jsx("section", { className: "wpb-plan-selected-week", "aria-label": "Selected week sessions", children: renderWeekCard(featuredWeek) }), featuredWeek && projection.volume?.(program, featuredWeek.week, volOpen, () => setVolOpen(v => !v))] }), _jsxs(UiSection, { className: "wpb-plan-overview", "aria-label": "Schedule overview", children: [_jsx(UiSectionTitle, { children: "Schedule overview" }), (() => {
                const pw = featuredWeek;
                const days = projection.days(program,pw);
                return (_jsxs(_Fragment, { children: [_jsxs("dl", { className: "wpb-ui-stat-row wpb-plan-glance", children: [_jsx(UiStatTile, { label: "Length", value: `${plan.totalWeeks} wk` }), _jsx(UiStatTile, { label: "Sessions", value: `${days}/wk` }), _jsx(UiStatTile, { label: "Week sets", value: `${pw.sets}` })] }), _jsxs("div", { className: "wpb-plan-completion wpb-layout-bottom12", children: [_jsxs("div", { className: "wpb-s956-display-flex wpb-s956-justifycontent-space-between wpb-s956-marginbottom-4 wpb-type-support-muted", children: [_jsxs("span", { children: [plan.sessionsDone, " of ", plan.sessionsTotal, " sessions completed"] }), _jsxs("span", { className: "mono", style: { color: "var(--wpb-theme-accent-ink)", fontWeight: 700 }, children: [plan.percentDone, "%"] })] }), _jsx(UiWavyProgress, { label: "Program completion", value: Math.max(0, Math.min(100, plan.percentDone)), max: 100 })] })] }));
            })()] }), programs && _jsx(UiSection, { className: "wpb-plan-programs", "aria-label": "Programs", children: programs })] })] }));
}

 // Shared original disclosure and extracted original muscle-volume track.
 // This read-only slice deliberately does not invent landmarks or recovery status.
export function OriginalPlanVolumeCard({model,week,open,onToggle,label}){
    const ready=model?.status==='ready';
    const fmt=n=>String(Math.round(n*1000)/1000);
    const renderRows=(rows,kind)=>{
        const scale=Math.max(1,...rows.map(r=>Math.max(r.sets,r.bounds?.maximum??0)*1.1));
        return _jsxs('section',{ 'aria-label':kind,children:[
            _jsx(UiSectionTitle,{children:kind}),
            rows.map(r=>_jsxs('div',{className:'wpb-volume-part',children:[
                _jsxs('div',{className:'wpb-volume-part-trigger',children:[
                    _jsx('span',{className:'wpb-volume-label',children:label(r.name)+(r.kind==='regional'?' (region)':'')}),
                    _jsxs('span',{children:[
                        _jsx('span',{className:'mono wpb-volume-value',children:fmt(r.sets)}),
                        r.bounds&&_jsx('span',{className:'wpb-volume-note',children:' / '+fmt(r.bounds.target)+' planned'})
                    ]})
                ]}),
                _jsx(OriginalVolumeMeter,{name:label(r.name)+' '+kind.toLowerCase(),value:r.sets,scale,
                    ...r.bounds,color:'var(--wpb-theme-accent-ink)',valueText:fmt(r.sets)+' sets'+(r.bounds?', planning bounds '+fmt(r.bounds.minimum)+'–'+fmt(r.bounds.maximum):'')})
            ]},r.id))
        ]});
    };
    return _jsx(InfoCard,{icon:BarChart3,title:'Week '+week+' volume',open,onToggle,
        subtitle:ready?model.workingSets+' working sets':'Volume check unavailable',
        children:ready?_jsxs(_Fragment,{children:[
            _jsx('p',{className:'wpb-volume-help',children:'Planned working sets, not logged sets. Direct work and estimated muscle credits are separate; muscle and back-region totals overlap.'}),
            renderRows(model.direct,'Direct sets'),renderRows(model.credited,'Estimated muscle credits'),
            _jsx('p',{className:'wpb-volume-help',children:'Shaded ranges and target markers appear only for matching saved planning bounds. These are policy targets, not measured biological MEV or MRV.'})
        ]}):_jsx('p',{className:'wpb-volume-help',children:'The exact selected-week prescription could not be verified. No zero-volume estimate has been substituted.'})});
}
