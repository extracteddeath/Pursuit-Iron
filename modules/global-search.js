// B1080 (feature map): one search across the app — exercises, programs, logged workouts, settings and
// places. The sheet only finds and routes; each result opens its own screen, which stays the owner.
import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';
import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { SessionChoiceDialog } from './session-choice-dialog.js';
import { UiListItem, UiSearchField } from './ui-primitives.js';

const GROUPS = [['places', 'Go to'], ['exercises', 'Exercises'], ['programs', 'Programs'], ['workouts', 'Workouts'], ['settings', 'Settings']];
const PER_GROUP = 5;

const fold = text => String(text ?? '').toLocaleLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Rank: whole name first, then a word starting with the query, then anywhere in the name or detail.
// Every term must match, so "db row" finds "One-Arm Dumbbell Row" only if both appear.
export function searchApp(query, sources) {
    const terms = fold(query).split(/\s+/).filter(Boolean);
    const out = {};
    for (const [key] of GROUPS) {
        if (!terms.length) { out[key] = []; continue; }
        const scored = [];
        for (const item of sources?.[key] || []) {
            const name = fold(item.name), hay = name + ' ' + fold(item.detail) + ' ' + fold(item.keywords);
            if (!terms.every(t => hay.includes(t))) continue;
            const q = terms.join(' ');
            const score = name === q ? 0 : name.startsWith(q) ? 1 : name.split(/[\s\-–·/]+/).some(w => w.startsWith(terms[0])) ? 2 : 3;
            scored.push([score, item]);
        }
        scored.sort((a, b) => a[0] - b[0] || String(a[1].name).localeCompare(String(b[1].name)));
        out[key] = scored.slice(0, PER_GROUP).map(([, item]) => item);
    }
    return out;
}

export function GlobalSearchSheet({ sources, onPick, onClose, sheetDragRef, scopeDescription='Type to search everything in Pursuit Iron.', searchLabel='Search exercises, programs, workouts and settings', searchPlaceholder='Exercises, programs, workouts, settings', coverageDescription=null }) {
    const [query, setQuery] = useState('');
    const results = useMemo(() => searchApp(query, sources), [query, sources]);
    const count = GROUPS.reduce((n, [key]) => n + results[key].length, 0);
    return _jsx(SessionChoiceDialog, { title: 'Search', onClose, panelRef: sheetDragRef, className: 'wpb-global-search', children: _jsxs('div', {
        className: 'wpb-global-search-body', children: [
            _jsx(UiSearchField, { className: 'wpb-global-search-field', autoFocus: true, value: query, onChange: e => setQuery(e.target.value),
                'aria-label': searchLabel, placeholder: searchPlaceholder,
                spellCheck: false }),
            _jsx('p', { className: 'wpb-global-search-status', role: 'status', 'aria-live': 'polite',
                children: !query.trim() ? scopeDescription : count ? `${count} result${count === 1 ? '' : 's'}` : 'No matches. Try another word.' }),
            coverageDescription && _jsx('p', { className: 'wpb-rewrite-support', 'data-search-coverage': true, children: coverageDescription }),
            GROUPS.map(([key, title]) => results[key].length > 0 && _jsxs('section', { className: 'wpb-global-search-group', 'aria-label': title, 'data-search-group': key, children: [
                _jsx('h3', { children: title }),
                results[key].map(item => _jsx(UiListItem, { className: 'wpb-global-search-row', onClick: () => onPick({ kind: key, id: item.id, item }),
                    'data-search-result': `${key}:${item.id}`, headline: item.name, supporting: item.detail || null,
                    trailing: _jsx(ChevronRight, { size: 18, 'aria-hidden': true }) }, item.id))
            ] }, key))
        ] }) });
}
