import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';
import { useMemo, useState } from 'react';
import { daysInWeek, SPLITS, summarizeSession, weeksOf, EXERCISES, reviewWeek, compareExecutableWeekPrescriptions } from './engine-api.js';
import { publicSplitName } from './next-engine/method-policy.js';
import { SessionChoiceDialog } from './session-choice-dialog.js';
import { UiAction, UiField, UiSummary } from './ui-primitives.js';

function cycleWeekTotals(program, week) {
    const exercises = new Map();
    const workouts = [];
    let sets = 0, minutes = 0, singles = 0;
    const days = daysInWeek(program, week);
    for (const day of days) {
        const session = summarizeSession(program, day, week);
        sets += session.sets;
        minutes += session.minutes;
        workouts.push({ label: day.label, exercises: session.exercises });
        for (const row of session.exercises) {
            const rowSets = Number(row.cell.sets);
            if (rowSets === 1) singles++;
            const entry = exercises.get(row.id) || { name: row.ex.name, sets: 0 };
            entry.sets += rowSets;
            exercises.set(row.id, entry);
        }
    }
    return { sets, minutes, singles, sessions: days.length, exercises, workouts };
}
export function CycleBlockComparison({ blocks }) {
    const [week, setWeek] = useState(1);
    const available = blocks.filter(block => block.program);
    if (available.length < 2) return null;
    const max = Math.max(...available.map(block => weeksOf(block.program)));
    const rows = available.map(block => {
        const actualWeek = Math.min(week, weeksOf(block.program));
        return { ...block, week: actualWeek, ...cycleWeekTotals(block.program, actualWeek) };
    });
    const exercises = new Map(rows.flatMap(row => [...row.exercises].map(([id, ex]) => [id, ex.name])));
    const measures = [["Working sets", r => r.sets], ["Sessions", r => r.sessions],
        ["Estimated minutes", r => r.minutes], ["One-set exercise entries", r => r.singles]];
    return _jsxs("section", { className: "wpb-cycle-comparison", "aria-label": "Block comparison", children: [
        _jsxs("label", { className: "wpb-cycle-preview-week", children: ["Working week",
            _jsx(UiField, { as: "select", className: "wpb-cycle-preview-select", value: week,
                onChange: e => setWeek(Number(e.target.value)), children: Array.from({ length: max }, (_, i) =>
                    _jsx("option", { value: i+1, children: `Week ${i+1}` }, i)) })] }),
        _jsx("p", { className: "wpb-type-support-muted", children: "Shorter blocks show their last working week." }),
        _jsx("div", { className: "wpb-cycle-comparison-scroll", role: "region", "aria-label": "Compare block volume and exercises", tabIndex: 0,
            children: _jsxs("table", { children: [
                _jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Weekly totals" }),
                    rows.map(row => _jsxs("th", { scope: "col", children: [row.label, _jsx("small", { children: `Week ${row.week}` })] }, row.id))] }) }),
                _jsxs("tbody", { children: [
                    measures.map(([label, read]) => _jsxs("tr", { children: [_jsx("th", { scope: "row", children: label }),
                        rows.map(row => _jsx("td", { children: read(row) }, row.id))] }, label)),
                    _jsx("tr", { children: _jsx("th", { colSpan: rows.length+1, scope: "rowgroup", children: "Working sets by exercise" }) }),
                    [...exercises].sort((a,b) => a[1].localeCompare(b[1])).map(([id, name]) => _jsxs("tr", { children: [
                        _jsx("th", { scope: "row", children: name }),
                        rows.map(row => _jsx("td", { children: row.exercises.get(id)?.sets ?? "—" }, row.id))
                    ] }, id))
                ] })
            ] }) })
    ] });
}
export function CycleRefreshReview({ review, busy, onApply, onClose }) {
    const { blocks, error } = useMemo(() => {
        if (review.error) return { blocks: [], error: review.error };
        try {
            return { blocks: (review.refreshed?.blocks ?? []).map(program => {
                const before = review.owner.saved.find(saved => saved.id === program.id);
                return { before, program, weeks: Array.from({ length: weeksOf(program) + Number(!!program.config?.deload) }, (_, i) => {
                    const week = i + 1;
                    const prior = reviewWeek(before, week, EXERCISES), next = reviewWeek(program, week, EXERCISES);
                    return { week, before: prior, after: next, changes: compareExecutableWeekPrescriptions(prior, next) };
                }) };
            }) };
        } catch (err) {
            return { blocks: [], error: String(err?.message || "The saved prescriptions could not be compared.") };
        }
    }, [review]);
    if (error)
        return _jsx(SessionChoiceDialog, { title: "Refresh needs a review", onClose, className: "wpb-cycle-refresh-blocked",
            children: _jsx("p", { role: "alert", children: error }) });
    return _jsx(SessionChoiceDialog, { title: "Review refreshed blocks", onClose, dismissible: !busy, className: "wpb-cycle-refresh-review",
        children: _jsxs("div", { children: [
            blocks.map(({ before, program, weeks }) => _jsxs("section", { children: [
                _jsx("h3", { children: program.blockLabel || program.name }),
                _jsx("p", { children: [before.config.split, program.config.split].map(split => publicSplitName(split, SPLITS[split]?.name))
                    .filter((split, i, list) => !i || split !== list[i-1]).join(" → ") }),
                weeks.map(row => {
                    const singles = view => view.sessions.flatMap(day => day.exercises).filter(ex => ex.sets === 1).length;
                    const labels = { slot: "Exercise order", legacyId: "Exercise variant", sets: "Sets", reps: "Reps", rir: "RIR",
                        restSeconds: "Rest (seconds)", progressionStyle: "Progression", technique: "Technique", rawTechnique: "Technique details",
                        role: "Training role", effortProfile: "Effort profile", linked: "Superset link" };
                    const format = (field, value) => {
                        if (value == null || value === "") return "None";
                        if (typeof value === "boolean") return value ? "Yes" : "No";
                        if (field === "slot") return String(value + 1);
                        if (Array.isArray(value)) return value.join("–");
                        return typeof value === "object" ? JSON.stringify(value) : String(value).replaceAll("_", " ");
                    };
                    const target = ex => ex ? [ex.sets + " sets", format("reps", ex.reps) + " reps", format("rir", ex.rir) + " RIR",
                        format("restSeconds", ex.restSeconds) + "s rest"].join(" · ") : "No saved sets";
                    return _jsxs("details", { className: "wpb-cycle-preview-day", children: [
                        _jsx(UiSummary, { className: "wpb-cycle-preview-summary", children:
                            `${row.week > weeksOf(program) ? "Deload" : "Week " + row.week} · ${row.before.sets} → ${row.after.sets} sets` }),
                        _jsx("p", { children: `${singles(row.before)} → ${singles(row.after)} one-set exercise entries` }),
                        row.changes.length ? _jsx("ul", { children: row.changes.map(change => {
                            const a = change.before, b = change.after, exercise = a || b;
                            const day = (a ? row.before : row.after).sessions.find(s => s.exercises.some(e => e.key === exercise.key));
                            return _jsxs("li", { children: [
                                _jsx("strong", { children: `${day?.label || "Session"} · ${exercise.name}` }),
                                _jsx("div", { children: `${target(a)} → ${b ? target(b) : "Removed"}` }),
                                (change.changedFields || []).filter(field => !["sets","reps","rir","restSeconds"].includes(field)).map(field =>
                                    _jsx("div", { children: `${labels[field] || field}: ${format(field, a[field])} → ${format(field, b[field])}` }, field))
                            ] }, exercise.key);
                        }) }) : _jsx("p", { children: "The weekly exercise prescriptions match." })
                    ] }, row.week);
                })
            ] }, program.id)),
            _jsxs("div", { className: "wpb-cycle-refresh-review-actions", children: [
                _jsx(UiAction, { variant: "text", disabled: busy, onClick: onClose, children: "Cancel" }),
                _jsx(UiAction, { variant: "primary", disabled: busy, onClick: onApply, children: busy ? "Saving…" : "Save refreshed blocks" })
            ] })
        ] }) });
}
