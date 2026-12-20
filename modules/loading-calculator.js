import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';
import { useState, useEffect } from 'react';
import { SessionChoiceDialog } from './session-choice-dialog.js';
import { UiChoice, UiAction, UiField } from './ui-primitives.js';
import { repMaxPreview } from './calculator-estimates.js';

const RIR_REPS = [3, 5, 8, 10, 12, 15], RIR_COLUMNS = [0, 1, 2, 3];
export function rirLoad(oneRM, reps, rir, increment) {
    const raw = Number(oneRM) / (1 + (reps + rir) / 30);
    const step = Number(increment) > 0 ? Number(increment) : 1;
    return Number.isFinite(raw) && raw > 0 ? Math.round(Math.floor(raw / step + 1e-9) * step * 1000) / 1000 : 0;
}
export function PlateCalcSheet({ unit, onClose, initialBar = 'barbell', initialWeight = '', initialTab = 'plates', sheetDragRef, selectNumericInput, tools, context = null, contextForTab = null }) {
    const [tab, setTab] = useState(initialTab === 'orm' || initialTab === 'rir' ? 'orm' : 'plates');
    // Exercises' "RIR loads" tool opens the 1RM pane at its load-by-RIR table.
    useEffect(() => { if (initialTab !== 'rir' || contextForTab) return; const t = setTimeout(() => document.querySelector('.wpb-calculator-rir')?.scrollIntoView({ block: 'start' }), 120); return () => clearTimeout(t); }, [initialTab]);
    const [chosenBar, setBar] = useState(initialBar);
    const bars = tools.bars, bar = bars.some(b => b.id === chosenBar) ? chosenBar : bars[0]?.id;
    const [weight, setWeight] = useState(initialWeight == null ? '' : String(initialWeight));
    const [ormWeight, setOrmWeight] = useState(''), [ormReps, setOrmReps] = useState('');
    const load = bar === undefined ? {status:'unavailable',plates:[]} : tools.preview(weight, bar), estimate = repMaxPreview(ormWeight, ormReps, unit);
    const inputProps = { inputMode:'decimal', onFocus:selectNumericInput, onClick:selectNumericInput, className:'mono wpb-ui-control wpb-calculator-input' };
    const label = value => Math.round(value * 1000000) / 1000000;
    const plateView = _jsxs('div', { className:'wpb-calculator-pane', children:[
        _jsx('div', { role:'group', 'aria-label':'Bar type', className:'wpb-calculator-bars', children:bars.map(({id:kind,label:barLabel,barWeight}) =>
            _jsxs(UiChoice, { selected:bar===kind, className:'wpb-calculator-bar', onClick:()=>setBar(kind), children:[
                _jsx('strong', {children:barLabel}), _jsx('span', {children:`${barWeight} ${unit} empty`})
            ] }, kind)) }),
        !bars.length && _jsx('p',{role:'status','data-calculator-inventory-unavailable':true,children:'No confirmed bar or Smith inventory for the selected gym and unit. Configure physical equipment in Gyms before calculating plates.'}),
        _jsxs('div', {className:'wpb-calculator-field',children:[
            _jsx('label', {htmlFor:'calculator-target',children:`Target weight (${unit})`}),
            _jsx(UiField, { ...inputProps,id:'calculator-target',placeholder:unit==='kg'?'e.g. 100':'e.g. 225',value:weight,disabled:!bars.length,onChange:event=>setWeight(event.target.value),
                'aria-invalid':load.status==='invalid','aria-describedby':'calculator-target-help'}),
            _jsx('p', {id:'calculator-target-help',className:load.status==='invalid'?'wpb-calculator-error':'wpb-calculator-help',role:load.status==='invalid'?'alert':undefined,
                children:load.status==='invalid'?'Enter a complete, nonnegative weight within the supported loading range.':'Include the empty bar in the total. Plates reflect your selected gym.'})
        ]}),
        !['empty','invalid','unavailable'].includes(load.status) && _jsxs('section', {className:'wpb-calculator-result','data-load-result':load.status,'aria-live':'polite',children:[
            load.status==='below_bar' ? _jsx('p', {children:`This target is below the ${load.barW} ${unit} empty bar.`}) : _jsxs('div', {children:[
                _jsx('strong', {className:'mono wpb-calculator-load',children:`${label(load.achievable)} ${unit}`}),
                _jsx('p', {children:load.status==='exact'?(load.plates.length?'Exact load · same plates on each side':'Empty bar · no plates needed')
                    :load.status==='no_plates'?'Closest loadable. No available plate combination fits this target.':'Closest loadable at or below your target.'})
            ]}),
            load.nextAbove!=null && _jsx('p',{children:`Next available above target: ${label(load.nextAbove)} ${unit}`}),
            load.plates.length>0 && _jsxs('div', {children:[
                _jsx('div', {className:'wpb-visual-plate-bar wpb-calculator-visual',role:'img','data-plate-side':'one',
                    'aria-label':`One side of the barbell: ${load.plates.join(', ')} ${unit} plates, inner to outer. ${load.barW} ${unit} bar.`,
                    children:_jsxs('div', {className:'wpb-calculator-sleeve','aria-hidden':true,children:[
                        _jsx('span', {className:'wpb-calculator-shaft'}),
                        ...load.plates.map((plate,index)=>_jsx('span', {className:'wpb-visual-plate wpb-calculator-plate','data-plate':plate,
                            style: { '--wpb-plate-height':`${Math.round(36+Math.min(1,plate/Math.max(...load.plates))*56)}px`},children:plate},index)),
                        _jsx('span', {className:'wpb-calculator-collar'})
                    ]})}),
                _jsx('p', {children:'Load these plates on each side:'}),
                _jsx('div', {className:'wpb-calculator-plate-list',children:load.plates.map((plate,index)=>_jsx('span',{className:'mono',children:`${plate} ${unit}`},index))}),
                _jsx('p', {children:`${load.barW} ${unit} bar + ${load.plates.length} ${load.plates.length===1?'plate':'plates'} per side`})
            ]})
        ]})
    ]});
    // Direct RIR entry presents the requested result first; the 1RM entry
    // retains its percentage-first order. Both use the same estimate.
    const prioritizeRir = !!contextForTab && initialTab === 'rir';
    const rirTable = estimate.status==='valid' && _jsxs('table',{className:'wpb-calculator-rir','aria-label':'Load by reps and reps in reserve',children:[
                _jsx('caption',{children:'Load by reps and RIR'}),
                _jsx('thead',{children:_jsxs('tr',{children:[_jsx('th',{scope:'col',children:'Reps'}),...RIR_COLUMNS.map(rir=>_jsx('th',{scope:'col',children:`RIR ${rir}`},rir))]})}),
                _jsx('tbody',{children:RIR_REPS.map(reps=>_jsxs('tr',{children:[_jsx('th',{scope:'row',className:'mono',children:reps}),
                    ...RIR_COLUMNS.map(rir=>_jsx('td',{className:'mono','data-rir-load':`${reps}-${rir}`,children:rirLoad(estimate.oneRM,reps,rir,estimate.increment)},rir))]},reps))})
            ]});
    const ormView = _jsxs('div', {className:'wpb-calculator-pane',children:[
        _jsxs('div', {className:'wpb-calculator-fields',children:[
            _jsxs('div', {className:'wpb-calculator-field',children:[_jsx('label',{htmlFor:'calculator-orm-weight',children:`Weight (${unit})`}),
                _jsx(UiField, { ...inputProps,id:'calculator-orm-weight',value:ormWeight,onChange:event=>setOrmWeight(event.target.value),
                    'aria-invalid':estimate.weightStatus==='invalid','aria-describedby':'calculator-orm-help'})]}),
            _jsxs('div', {className:'wpb-calculator-field',children:[_jsx('label',{htmlFor:'calculator-orm-reps',children:'Completed reps'}),
                _jsx(UiField, { ...inputProps,id:'calculator-orm-reps',inputMode:'numeric',value:ormReps,onChange:event=>setOrmReps(event.target.value),
                    'aria-invalid':estimate.repsStatus==='invalid','aria-describedby':'calculator-orm-help'})]})
        ]}),
        _jsx('p',{id:'calculator-orm-help',className:estimate.status==='invalid'?'wpb-calculator-error':'wpb-calculator-help',role:estimate.status==='invalid'?'alert':undefined,
            children:estimate.status==='invalid'?`Enter a positive weight and a whole rep count from 1 to ${estimate.maxReps}.`:`Use 1–${estimate.maxReps} completed reps. This is an estimate, not a tested maximum.`}),
        estimate.status==='valid' && _jsxs('div',{className:'wpb-calculator-result',children:[
            _jsx('h3',{children:'Estimated 1RM'}),
            _jsx('strong',{className:'mono wpb-calculator-max','data-estimated-max':estimate.oneRM,children:`${estimate.oneRM} ${unit}`}),
            _jsx('p',{children:prioritizeRir?'Epley estimate · loads by reps and RIR':'Epley estimate · training percentages below'}),
            prioritizeRir && rirTable,
            _jsx('div',{className:'wpb-calculator-percentages',children:estimate.percentages.map(({percent,load})=>
                _jsxs(UiAction,{'data-calculator-percent':percent,'aria-label':`${percent}%: ${load} ${unit}. View plates`,onClick:()=>{setWeight(String(load));setTab('plates');},children:[
                    _jsx('span',{children:`${percent}%`}),_jsx('strong',{className:'mono',children:`${load} ${unit}`})
                ]},percent))}),
            _jsx('p',{children:`Estimates round down to ${estimate.increment} ${unit} steps. Tap a load to check the plates your gym can provide.`}),
            !prioritizeRir && rirTable
        ]})
    ]});
    return _jsx(SessionChoiceDialog,{title:'Calculators',onClose,panelRef:sheetDragRef,className:'wpb-loading-calculator',children:_jsxs('div',{className:'wpb-calculator-body wpb-scroll',children:[
        !contextForTab && context,
        _jsx('div',{role:'group','aria-label':'Calculator',className:'wpb-calculator-tabs',children:[['plates','Plates'],['orm','1RM estimate']].map(([id,text])=>
            _jsx(UiChoice,{selected:tab===id,onClick:()=>setTab(id),children:text},id))}),
        contextForTab && contextForTab(tab),
        contextForTab && tab==='orm' && initialTab==='rir' && estimate.status!=='valid' && _jsx('p',{className:'wpb-calculator-help',children:'Enter a recent working set to see estimated loads for your rep target and reps in reserve.'}),
        tab==='plates'?plateView:ormView
    ]})});
}
