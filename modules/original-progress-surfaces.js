// Extracted original Progress tab rail and empty-state presentation.
// This module never reads or writes training state.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {TrendingUp} from 'lucide-react';
import {useState} from 'react';
import {UiClickable,UiSectionTitle,UiCard,UiField} from './ui-primitives.js';
import {OriginalVolumeMeter} from './program-volume-meter.js';
export function OriginalProgressTabs({tab,setTab,disabled=false,destinations}){
    return _jsx("div", { className: "wpb-root-support", children: _jsx("div", { role: "tablist", "aria-label": "Progress sections", className: "wpb-premium-tabs"+(destinations?" wpb-rewrite-progress-tabs":""), children: [["overview", "Overview"], ["sessions", "History"], ["progress", "Lifts"], ["volume", "Volume"], ["body", "Body"]] /* B1091: Score (strength standards) opens from Overview and You, under Overview */.map(([k, label]) => (_jsx(UiClickable, { role: "tab", "aria-selected": tab === k || (k === "overview" && tab === "strength"), onClick: () => setTab(k), disabled, "data-rewrite-destination": destinations?.[k], className: "wpb-progress-tab",  children: label }, k))) }) });
}
export function OriginalProgressEmpty({palette:C,description='Hit play on a day to start training.',children}){
    return _jsxs("div", { className: "wpb-progress-empty", children: [_jsx(TrendingUp, { size: 46, color: C.border, className: "wpb-progress-empty-icon" }), _jsx("div", { className: "wpb-progress-empty-title", children: "No workouts logged yet." }), _jsx("div", { className: "wpb-progress-empty-copy", children: description }), children] });
}
// Display actual replay-derived dose with the original shared volume tracks.
// No invented biological landmarks or inferred archived workout credit.
export function OriginalLoggedVolume({model,label}){
    const [kind,setKind]=useState('both'),[order,setOrder]=useState('dose'),[query,setQuery]=useState('');
    if(model?.status!=='ready')return _jsx('p',{role:'status',children:'Verified logged volume is unavailable.'});
    const groups=[['Direct sets',model.direct,'direct'],['Estimated muscle credits',model.credited,'credited']].filter(([, ,id])=>kind==='both'||kind===id);
    const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const visible=rows=>rows.filter(r=>terms.every(t=>label(r.name).toLowerCase().includes(t))).sort((a,b)=>
        order==='name'?label(a.name).localeCompare(label(b.name))||a.id.localeCompare(b.id):b.sets-a.sets||label(a.name).localeCompare(label(b.name))||a.id.localeCompare(b.id));
    return _jsxs(UiCard,{className:'wpb-progress-card','data-logged-volume':model.workingSets,children:[
        _jsx(UiSectionTitle,{children:'Volume · last 7 days'}),
        _jsx('p',{className:'wpb-volume-help',children:model.workingSets+' performed working sets across '+model.workouts+' verified workouts.'}),
        _jsx('p',{className:'wpb-volume-help',children:(model.partial?'Archived or unmatched training is excluded. These are verified totals only. ':'')+'Direct sets and estimated muscle credits are separate; overlapping muscle totals are not additive. Filters do not change the period totals or meter scale.'}),
        _jsxs('section',{'aria-label':'Muscle recovery evidence','data-muscle-recovery-evidence':true,children:[
            _jsx(UiSectionTitle,{children:'Muscle recovery evidence'}),
            _jsx('p',{className:'wpb-volume-help',children:'Direct working sets and time since the last verified workout completion within the last 7 days. This is training history, not a recovery score or a recommendation to train.'}),
            model.partial&&_jsx('p',{className:'wpb-volume-help',children:'Archived or unmatched activity may change the picture.'}),
            !(model.recovery?.length)&&_jsx('p',{children:'No verified direct muscle work in this period.'}),
            ...(model.recovery??[]).slice().sort((a,b)=>a.hoursSinceCompletion-b.hoursSinceCompletion||label(a.name).localeCompare(label(b.name))).map(r=>_jsxs('div',{'data-muscle-recovery-row':r.id,'data-recovery-sets':r.sets,'data-recovery-sessions':r.sessions,'data-recovery-last-completed':r.lastCompletedAt,children:[
                _jsx('strong',{children:label(r.name)}),
                _jsx('p',{className:'wpb-volume-help',children:r.sets+' direct sets · '+r.sessions+' '+(r.sessions===1?'workout':'workouts')+' · '+(r.hoursSinceCompletion===0?'Less than 1 hour':r.hoursSinceCompletion+' hours')+' since last completion'})
            ]},r.id))
        ]}),
        _jsxs('label',{children:['Muscle or region',_jsx(UiField,{type:'search',value:query,'data-volume-search':true,onChange:e=>setQuery(e.target.value)})]}),
        _jsxs('label',{children:['Volume measurement',_jsx(UiField,{as:'select',value:kind,'data-volume-measurement':true,onChange:e=>setKind(e.target.value),children:[
            _jsx('option',{value:'both',children:'Both, shown separately'}),_jsx('option',{value:'direct',children:'Direct sets only'}),_jsx('option',{value:'credited',children:'Estimated muscle credits only'})]})]}),
        _jsxs('label',{children:['Sort muscles',_jsx(UiField,{as:'select',value:order,'data-volume-order':true,onChange:e=>setOrder(e.target.value),children:[
            _jsx('option',{value:'dose',children:'Highest volume first'}),_jsx('option',{value:'name',children:'Muscle name'})]})]}),
        ...groups.map(([name,rows,id])=>_jsxs('section',{'aria-label':name,'data-volume-group':id,children:[
            _jsx(UiSectionTitle,{children:name}),
            !rows.length&&_jsx('p',{children:'No verified working sets in this period.'}),
            rows.length>0&&!visible(rows).length&&_jsx('p',{role:'status',children:'No muscles match this search.'}),
            ...visible(rows).map(r=>_jsxs('div',{className:'wpb-volume-part','data-volume-row':r.id,'data-volume-sets':r.sets,children:[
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
