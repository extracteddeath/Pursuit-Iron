// Freestyle start sheet, ported from the M3 prototype's routines: an empty workout, or one tap
// into a routine saved from an earlier freestyle session (saved programs flagged `quick`).
import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';
import { useMemo, useState } from 'react';
import { Play, Plus, Trash2, ChevronRight } from 'lucide-react';
import { UiAction, UiIconAction, UiListItem, UiClickable, UiField } from './ui-primitives.js';
import { UiSheet } from './ui-sheet.js';
import { EX_BY_ID, weeksOf } from './engine-api.js';

const DAY_MS = 86400000;

/** Saved routines, most recently trained first, each with its lift names and last session date. */
export function routineList(saved = [], history = []) {
    const last = new Map();
    for (const h of history || []) if (h?.programId && Number(h.date) > (last.get(h.programId) || 0)) last.set(h.programId, Number(h.date));
    return (saved || []).filter(p => p?.quick && p.days?.[0]?.exercises?.length).map(p => ({
        program: p, id: p.id, name: p.name || 'Routine',
        lifts: p.days[0].exercises.map(id => EX_BY_ID[id]?.name).filter(Boolean),
        lastAt: last.get(p.id) || 0
    })).sort((a, b) => (b.lastAt - a.lastAt) || ((Number(b.program.createdAt) || 0) - (Number(a.program.createdAt) || 0)));
}

export function routineWhen(lastAt, now = Date.now()) {
    if (!lastAt) return 'Not trained yet';
    const days = Math.floor((now - lastAt) / DAY_MS);
    return days <= 0 ? 'Trained today' : days === 1 ? 'Trained yesterday' : `Trained ${days} days ago`;
}

export function RoutinePickerSheet({ routines, onStartEmpty, onStart, onRemove, onClose }) {
    return _jsx(UiSheet, { id: 'routine-picker', 'data-routine-picker': true, title: 'Freestyle', onClose, closeLabel: 'Close freestyle',
        className: 'wpb-routine-backdrop', children: [
            _jsxs(UiAction, { variant: 'tonal', className: 'wpb-routine-empty', onClick: onStartEmpty, children: [_jsx(Plus, { size: 18, 'aria-hidden': true }), 'Empty workout'] }, 'empty'),
            _jsx('h3', { className: 'wpb-ui-list-subheader', children: 'Your routines' }, 'head'),
            _jsx('div', { className: 'wpb-ui-list', children: routines.map(r => _jsxs('div', { className: 'wpb-ui-list-row', children: [
                _jsx(UiListItem, { onClick: () => onStart(r.program), 'aria-label': `Start ${r.name}`,
                    leading: _jsx(Play, { size: 18, 'aria-hidden': true }), headline: r.name, supporting: r.lifts.join(' · '),
                    overline: `${r.lifts.length} ${r.lifts.length === 1 ? 'lift' : 'lifts'} · ${routineWhen(r.lastAt)}` }),
                onRemove && _jsx(UiIconAction, { className: 'wpb-routine-remove', onClick: () => onRemove(r.program), 'aria-label': `Remove ${r.name}`, children: _jsx(Trash2, { size: 16, 'aria-hidden': true }) })
            ] }, r.id)) }, 'list'),
            _jsx('p', { className: 'wpb-routine-hint', children: 'Finish a freestyle workout with “Save as routine” to add one here.' }, 'hint')
        ] });
}

// Saved training selection uses the same existing sheet chrome; activation stays in App.
export function ProgramSwitcherSheet({ saved, cycles, history, activeId, onPick, onClose, sheetDragRef, mutedColor }) {
    const [q, setQ] = useState("");
    const rows = useMemo(() => {
        const cycleById = Object.fromEntries((cycles || []).map(c => [c.id, c]));
        const doneBy = {};
        for (const h of history || [])
            if (h && h.programId)
                doneBy[h.programId] = (doneBy[h.programId] || 0) + 1;
        return (saved || []).map(p => {
            const cyc = p.cycleId ? cycleById[p.cycleId] : null;
            const meta = cyc && (cyc.blockMeta || []).find(m => m.id === p.id);
            const days = (p.days || []).length;
            const weeks = weeksOf(p) + (p.config?.deload ? 1 : 0);
            const total = days * weeks;
            const done = Math.min(doneBy[p.id] || 0, total);
            const cycleIndex = cyc ? (cyc.blockIds || []).indexOf(p.id) : -1;
            const lockedPreview = !!(cyc?.engineSource === "pursuit-next" && !cyc.done && cycleIndex >= 0 && cycleIndex !== (cyc.activeBlock || 0));
            return { p, id: p.id, name: p.name, days, weeks, done, total,
                pct: total ? Math.round((done / total) * 100) : 0,
                cycleName: cyc ? (cyc.name || "Cycle") : null, blockLabel: meta ? meta.label : (p.blockLabel || null),
                active: p.id === activeId, lockedPreview, last: doneBy[p.id] ? 1 : 0 };
        }).sort((a, b) => (a.active ? -1 : b.active ? 1 : 0) || Number(a.lockedPreview)-Number(b.lockedPreview) || b.last - a.last || a.name.localeCompare(b.name));
    }, [saved, cycles, history, activeId]);
    const needle = q.trim().toLowerCase();
    const shown = needle ? rows.filter(r => r.name.toLowerCase().includes(needle) || (r.cycleName || "").toLowerCase().includes(needle)) : rows;
    return (_jsx("div", { onClick: onClose, className: "wpb-backdrop wpb-selection-backdrop", children: _jsxs("div", { ref: sheetDragRef, "data-sheet-drag": true, onClick: e => e.stopPropagation(), className: "wpb-scroll wpb-switcher-sheet wpb-selection-sheet", children: [_jsxs("div", { className: "wpb-selection-heading", children: [_jsxs("div", { className: "wpb-selection-copy", children: [_jsx("div", { className: "wpb-selection-title", children: "Switch program" }), _jsx("div", { className: "wpb-selection-intro", children: "Your next workout comes from whichever is active." })] }), _jsx(UiAction, { variant: "primary", onClick: onClose, className: "wpb-switcher-done", children: "Done" })] }), rows.length > 3 && (_jsx(UiField, { value: q, onChange: e => setQ(e.target.value), placeholder: "Search programs\u2026", "aria-label": "Search programs", className: "wpb-switcher-search" })), _jsxs("div", { className: "wpb-switcher-list", children: [shown.map(r => (_jsxs(UiClickable, { onClick: () => { if (r.active || r.lockedPreview)
                                return; onClose(); onPick(r.id); }, "aria-label": r.active ? `${r.name}, currently active` : r.lockedPreview ? `${r.name}, locked cycle phase` : `Switch to ${r.name}`, "data-state": r.active ? "active" : r.lockedPreview ? "locked" : "available", disabled: r.active || r.lockedPreview, className: `wpb-switcher-row ${r.active || r.lockedPreview ? "" : "pressable"}`, children: [_jsxs("div", { className: "wpb-selection-copy", children: [_jsxs("div", { className: "wpb-switcher-name-row", children: [_jsx("span", { className: "wpb-switcher-name", children: r.name }), r.active && _jsx("span", { className: "mono wpb-switcher-active", children: "Active" }), r.lockedPreview && _jsx("span", { className: "mono wpb-switcher-locked", children: "Adapts later" })] }), r.cycleName && (_jsxs("div", { className: "mono wpb-switcher-cycle", children: [r.cycleName, r.blockLabel ? ` · ${r.blockLabel}` : ""] })), _jsxs("div", { className: "mono wpb-switcher-dose", children: [r.days, "\u00D7/wk \u00B7 ", r.weeks, " wk", r.total ? ` · ${r.done}/${r.total} done` : ""] })] }), r.total > 0 && (_jsxs("div", { className: "mono wpb-switcher-progress", "data-has-progress": r.pct > 0, children: [r.pct, "%"] })), !r.active && _jsx(ChevronRight, { size: 16, color: mutedColor, className: "wpb-selection-chevron" })] }, r.id))), !shown.length && _jsxs("div", { className: "wpb-switcher-empty", children: ["No programs match \u201C", q, "\u201D."] })] })] }) }));
}
