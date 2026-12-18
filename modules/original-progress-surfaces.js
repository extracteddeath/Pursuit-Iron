// Extracted original Progress tab rail and empty-state presentation.
// This module never reads or writes training state.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {TrendingUp} from 'lucide-react';
import {UiClickable,UiSectionTitle,UiCard} from './ui-primitives.js';
import {OriginalVolumeMeter} from './program-volume-meter.js';
export function OriginalProgressTabs({tab,setTab,disabled=false,destinations}){
    return _jsx("div", { className: "wpb-root-support", children: _jsx("div", { role: "tablist", "aria-label": "Progress sections", className: "wpb-premium-tabs", children: [["overview", "Overview"], ["sessions", "History"], ["progress", "Lifts"], ["volume", "Volume"], ["body", "Body"]] /* B1091: Score (strength standards) opens from Overview and You, under Overview */.map(([k, label]) => (_jsx(UiClickable, { role: "tab", "aria-selected": tab === k || (k === "overview" && tab === "strength"), onClick: () => setTab(k), disabled, "data-rewrite-destination": destinations?.[k], className: "wpb-progress-tab",  children: label }, k))) }) });
}
export function OriginalProgressEmpty({palette:C,children}){
    return _jsxs("div", { className: "wpb-progress-empty", children: [_jsx(TrendingUp, { size: 46, color: C.border, className: "wpb-progress-empty-icon" }), _jsx("div", { className: "wpb-progress-empty-title", children: "No workouts logged yet." }), _jsx("div", { className: "wpb-progress-empty-copy", children: "Hit play on a day to start training." }), children] });
}
// Display actual replay-derived dose with the original shared volume tracks.
// No invented biological landmarks or inferred archived workout credit.
export function OriginalLoggedVolume({model,label}){
    if(model?.status!=='ready')return _jsx('p',{role:'status',children:'Verified logged volume is unavailable.'});
    const groups=[['Direct sets',model.direct],['Estimated muscle credits',model.credited]];
    return _jsxs(UiCard,{className:'wpb-progress-card','data-logged-volume':model.workingSets,children:[
        _jsx(UiSectionTitle,{children:'Volume · last 7 days'}),
        _jsx('p',{className:'wpb-volume-help',children:model.workingSets+' performed working sets across '+model.workouts+' verified workouts.'}),
        _jsx('p',{className:'wpb-volume-help',children:model.partial?'Archived or unmatched training is excluded. These are verified totals only.':'Direct sets and estimated muscle credits are separate; overlapping muscle totals are not additive.'}),
        ...groups.map(([name,rows])=>_jsxs('section',{'aria-label':name,children:[
            _jsx(UiSectionTitle,{children:name}),
            !rows.length&&_jsx('p',{children:'No verified working sets in this period.'}),
            ...rows.map(r=>_jsxs('div',{className:'wpb-volume-part',children:[
                _jsxs('div',{className:'wpb-volume-part-trigger',children:[
                    _jsx('span',{className:'wpb-volume-label',children:label(r.name)}),
                    _jsx('span',{className:'mono wpb-volume-value',children:r.sets})
                ]}),
                _jsx(OriginalVolumeMeter,{name:label(r.name)+' '+name.toLowerCase(),value:r.sets,
                    scale:Math.max(1,...rows.map(x=>x.sets*1.1)),color:'var(--wpb-theme-accent-ink)',valueText:r.sets+' sets'})
            ]},r.id))
        ]},name))
    ]});
}
