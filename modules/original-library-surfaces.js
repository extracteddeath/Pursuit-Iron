// Extracted original LibraryView filters, grouped rows and empty state. Pure presentation:
// catalog and all history/goal/ban data are supplied by the current authority.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {useRef,useLayoutEffect} from 'react';
import {Search,Target,Ban,ChevronRight,Dumbbell,TrendingUp} from 'lucide-react';
import {UiSearchField,UiChoice,UiClickable,UiAction,UiSectionTitle} from './ui-primitives.js';

export function OriginalLibraryFilters({query,setQuery,part,setPart,equip,setEquip,searchRef,catalogCount,parts:PART_ORDER,partLabels:PART_LABEL,equipment:EQUIPMENT,children}){
    const controlsRef=useRef(null);
    useLayoutEffect(()=>{
        controlsRef.current?.querySelectorAll(":scope > .wpb-hscroll").forEach(group=>{
            const selected=group.querySelector('[aria-pressed="true"]');
            if(!selected)return;
            const box=selected.getBoundingClientRect(),bounds=group.getBoundingClientRect();
            if(box.left<bounds.left||box.right>bounds.right)
                group.scrollLeft+=box.left-bounds.left-(group.clientWidth-box.width)/2;
        });
    },[part,equip]);
    return _jsxs("div", { ref: controlsRef, className: "wpb-library-controls", children: [_jsx(UiSearchField, { ref: searchRef, className: "wpb-library-search", "aria-label": "Search exercises", value: query, onChange: e => setQuery(e.target.value), placeholder: `Search ${catalogCount} exercises…`, clearLabel: "Clear exercise search", onClear: () => { setQuery(""); searchRef.current?.focus({ preventScroll: true }); } }), _jsx("div", { className: "wpb-hscroll wpb-library-filter-strip wpb-library-filter-strip--muscles", children: [["all", "All muscles"], ...PART_ORDER.map(p => [p, PART_LABEL[p]])].map(([k, label]) => (_jsx(UiChoice, { kind: "filter", onClick: () => setPart(k), selected: part === k, className: "wpb-filter-chip wpb-filter-chip--primary", children: label }, k))) }), _jsx("div", { className: "wpb-hscroll wpb-library-filter-strip wpb-library-filter-strip--equipment", children: [["all", "Any equipment"], ["bodyweight", "Bodyweight"], ...EQUIPMENT.map(e => [e.id, e.label])].map(([k, label]) => (_jsx(UiChoice, { kind: "filter", onClick: () => setEquip(k), selected: equip === k, className: "wpb-filter-chip wpb-filter-chip--secondary", children: label }, k))) }), children] });
}

export function OriginalLibraryRows({list,grouped=true,partLabels:PART_LABEL,equipment:EQUIPMENT,bestFor=()=>0,goals=null,banned=null,detailId,onOpen,unit,palette:C}){
    return list.flatMap((e, i) => {
                        // B1097: rows group by muscle under sticky list subheaders, as connected M3 Expressive
                        // segments. Recent keeps its recency order, so it stays one flat group.
                        // Grouping is a presentation choice supplied by the owner.
                        const startsGroup = i === 0 || (grouped && list[i - 1].part !== e.part);
                        const endsGroup = i === list.length - 1 || (grouped && list[i + 1].part !== e.part);
                        const seg = startsGroup && endsGroup ? "only" : startsGroup ? "start" : endsGroup ? "end" : "mid";
                        const isBanned = banned?.includes(e.id);
                        const goal = goals?.[e.id];
                        const best = bestFor(e.id);
                        const row = (_jsxs(UiClickable, { onClick: () => onOpen(e.id), className: "wpb-library-row", "data-seg": seg, "aria-current": detailId === e.id ? "true" : undefined, "data-exercise-id": e.id, "data-library-last-verified": e.lastVerifiedAt, "data-banned": banned ? (isBanned ? "1" : "0") : undefined, children: [_jsxs("div", { className: "wpb-library-row-copy", children: [_jsxs("div", { className: "wpb-library-row-name", children: [e.name, e.custom && _jsx("span", { className: "wpb-library-row-custom", children: " \u00B7 custom" })] }), _jsxs("div", { className: "wpb-library-row-meta", children: [!grouped && PART_LABEL[e.part], !grouped && " \u00B7 ", e.type === "compound" ? "Compound" : e.type === "isolation" ? "Isolation" : e.type, " \u00B7 ", e.equip.length ? (EQUIPMENT.find(q => q.id === e.equip[0])?.label || (e.equip[0] === "bodyweight" ? "Bodyweight" : e.equip.length + " equip")) : "Bodyweight", e.lastVerifiedLabel && " · Last verified " + e.lastVerifiedLabel] })] }), best > 0 && _jsxs("span", { className: "mono wpb-library-row-best", children: [Math.round(best), unit] }), goal > 0 && _jsx(Target, { size: 13, color: best >= goal ? C.accentInk : C.faint, className: "wpb-library-row-mark" }), isBanned && _jsx(Ban, { size: 13, color: C.danger, className: "wpb-library-row-mark" }), _jsx(ChevronRight, { size: 16, color: C.faint, className: "wpb-library-row-mark" })] }, e.id));
                        return grouped && startsGroup ? [_jsx("h3", { className: "wpb-library-section", children: PART_LABEL[e.part] }, `section:${e.part}`), row] : [row];
                    });
}
export function OriginalLibraryEmpty({palette:C,onClear}){
    return (_jsxs("div", { className: "wpb-empty-state wpb-library-empty", children: [_jsx(Search, { size: 46, color: C.border, className: "wpb-library-empty-icon" }), _jsx("div", { className: "wpb-library-empty-title", children: "No exercises match." }), _jsx("div", { className: "wpb-library-empty-copy", children: "Clear the search and filters to see the full library." }), _jsx(UiAction, { variant: "text", onClick: onClear, className: "wpb-secondary-action wpb-empty-action wpb-library-empty-action", children: "Clear filters" })] }));
}

// The actual incumbent tool row; callers supply only their calculator opener.
export function OriginalLibraryTools({onCalc}){
    return _jsxs("section", { className: "wpb-library-tools", "aria-label": "Tools", children: [_jsx(UiSectionTitle, { children: "Tools" }), _jsx("div", { className: "wpb-library-tool-row", children: [["plates", "Plates", "Load the bar", Dumbbell], ["orm", "1RM", "Estimate a max", TrendingUp], ["rir", "RIR loads", "Weight by reps", Target]].map(([k, label, sub, Icon]) => _jsxs(UiClickable, { type: "button", className: "wpb-library-tool", "data-tool": k, onClick: () => onCalc(k), "aria-label": `${label} calculator`, children: [_jsx(Icon, { size: 20, "aria-hidden": true }), _jsx("strong", { children: label }), _jsx("span", { children: sub })] }, k)) })] });
}
