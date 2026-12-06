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

// The cycle is the switchable training destination, not each phase.
// Only a verified current block is eligible; finished cycles and all other
// phases remain accessible through the cycle browser, without activation.
export function switchableTrainingRows(saved = [], cycles = [], history = [], activeId = null) {
    const programs=new Map(saved.filter(p=>p?.id&&!p.quick).map(p=>[p.id,p]));
    const claimed=new Set(cycles.flatMap(c=>c.blockIds??[]));
    const doneBy=new Map();
    for(const h of history)if(h?.programId)doneBy.set(h.programId,(doneBy.get(h.programId)??0)+1);
    const makeRow=(p,cycle=null,index=null)=>{
        const days=p.days?.length??0,weeks=weeksOf(p)+(p.config?.deload?1:0);
        const total=days*weeks,done=Math.min(doneBy.get(p.id)??0,total);
        const blockLabel=cycle?(cycle.blockMeta??[]).find(m=>m.id===p.id)?.label??p.blockLabel??p.name:null;
        return {p,id:p.id,name:cycle?cycle.name||'Training cycle':p.name||'Program',
            cycleId:cycle?.id??null,blockLabel,index,blockCount:cycle?.blockIds.length??null,
            days,weeks,done,total,pct:total?Math.round(done/total*100):0,
            active:p.id===activeId,last:doneBy.get(p.id)?1:0};
    };
    const rows=[];
    for(const cycle of cycles){
        if(!cycle||cycle.done||!Array.isArray(cycle.blockIds)||!cycle.blockIds.length)continue;
        const index=cycle.activeBlock??0;
        if(!Number.isInteger(index)||index<0||index>=cycle.blockIds.length)continue;
        const p=programs.get(cycle.blockIds[index]);
        if(!p||p.cycleId!==cycle.id||p.cycleIndex!=null&&p.cycleIndex!==index)continue;
        rows.push(makeRow(p,cycle,index));
    }
    for(const p of programs.values()){
        if(!p.cycleId&&!claimed.has(p.id))rows.push(makeRow(p));
    }
    return rows.sort((a,b)=>Number(b.active)-Number(a.active)||b.last-a.last||a.name.localeCompare(b.name));
}

export function ProgramSwitcherSheet({ saved, cycles, history, activeId, onPick, onBrowseCycles, onClose, sheetDragRef, mutedColor }) {
    const [q,setQ]=useState("");
    const rows=useMemo(()=>switchableTrainingRows(saved,cycles,history,activeId),[saved,cycles,history,activeId]);
    const needle=q.trim().toLowerCase();
    const shown=needle?rows.filter(r=>[r.name,r.blockLabel,r.p.name].some(v=>String(v??'').toLowerCase().includes(needle))):rows;
    const row=r=>_jsxs(UiClickable,{onClick:()=>{if(onPick(r.id)!==false)onClose();},
        "aria-label":r.active?`${r.name}, currently active. View current training`:`Switch to ${r.name}`,
        "data-state":r.active?"active":"available","data-switch-cycle":r.cycleId??undefined,
        "data-switch-program":r.id,
        className:`wpb-switcher-row ${r.active?"":"pressable"}`,children:[
            _jsxs("div",{className:"wpb-selection-copy",children:[
                _jsxs("div",{className:"wpb-switcher-name-row",children:[
                    _jsx("span",{className:"wpb-switcher-name",children:r.name}),
                    r.active&&_jsx("span",{className:"mono wpb-switcher-active",children:"Active"})]}),
                r.cycleId&&_jsx("div",{className:"mono wpb-switcher-cycle",children:`Block ${r.index+1} of ${r.blockCount} · ${r.blockLabel}`}),
                _jsxs("div",{className:"mono wpb-switcher-dose",children:[r.days,"×/wk · ",r.weeks," wk",r.total?` · ${r.done}/${r.total} done`:""]})]}),
            r.total>0&&_jsxs("div",{className:"mono wpb-switcher-progress","data-has-progress":r.pct>0,children:[r.pct,"%"]}),
            !r.active&&_jsx(ChevronRight,{size:16,color:mutedColor,className:"wpb-selection-chevron"})]},r.id);
    return _jsx("div",{onClick:onClose,className:"wpb-backdrop wpb-selection-backdrop",children:
        _jsxs("div",{ref:sheetDragRef,"data-sheet-drag":true,onClick:e=>e.stopPropagation(),className:"wpb-scroll wpb-switcher-sheet wpb-selection-sheet",children:[
            _jsxs("div",{className:"wpb-selection-heading",children:[
                _jsxs("div",{className:"wpb-selection-copy",children:[
                    _jsx("div",{className:"wpb-selection-title",children:"Switch program"}),
                    _jsx("div",{className:"wpb-selection-intro",children:"Choose a training cycle or standalone program. Cycles resume at their current block."})]}),
                _jsx(UiAction,{variant:"primary",onClick:onClose,className:"wpb-switcher-done",children:"Done"})]}),
            rows.length>3&&_jsx(UiField,{value:q,onChange:e=>setQ(e.target.value),placeholder:"Search programs…","aria-label":"Search programs",className:"wpb-switcher-search"}),
            _jsxs("div",{className:"wpb-switcher-list",children:[
                ...[["Training cycles",shown.filter(r=>r.cycleId)],["Standalone programs",shown.filter(r=>!r.cycleId)]].flatMap(([title,items])=>
                    items.length?[_jsx("h3",{className:"wpb-ui-list-subheader",children:title},title),...items.map(row)]:[]),
                !shown.length&&_jsx("div",{className:"wpb-switcher-empty",children:needle?"No matching training plans.":"No available training plans."}),
                onBrowseCycles&&cycles?.length>0&&_jsx(UiListItem,{headline:"Browse training cycles",supporting:"View current, future and completed blocks without switching",onClick:()=>{onClose();onBrowseCycles();},trailing:_jsx(ChevronRight,{size:16,"aria-hidden":true})})
            ]})
        ]})});
}
