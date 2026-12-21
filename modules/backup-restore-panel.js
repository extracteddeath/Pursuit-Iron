// Backup UI owns staged previews and transfers. The App callbacks retain all persisted
// training, merge, compatibility and Undo decisions; this module never writes storage.
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from 'react/jsx-runtime';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, BarChart3, RefreshCw, Save, Share2, Smartphone, Upload } from 'lucide-react';
import { UiAction, UiChoice, UiField, UiSummary } from './ui-primitives.js';
import { InitialTransferSettingsPanel } from './initial-transfer-settings.js';

// Counts and omissions come directly from the importer. Ask about units only when
// the source omits them; choosing a unit re-runs the existing preview callback.
function CsvImportSummary({ summary, unit, csvUnit, onUnit }) {
    const fmtDate = ms => { try {
        return new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    } catch { return ''; } };
    const chosen = csvUnit || summary.weightUnit || unit;
    const list = names => names.slice(0, 6).join(', ') + (names.length > 6 ? ` and ${names.length - 6} more` : '');
    return _jsxs('div', { 'data-csv-import-summary': summary.source, className: 'wpb-backup-csv-summary', children: [
        _jsxs('div', { children: [
            _jsx('strong', { className: 'mono', children: summary.workouts }), ` workout${summary.workouts === 1 ? '' : 's'} · `,
            _jsx('strong', { className: 'mono', children: summary.sets }), ` working set${summary.sets === 1 ? '' : 's'}`,
            summary.first ? ` · ${fmtDate(summary.first)} – ${fmtDate(summary.last)}` : ''
        ] }),
        summary.unitAssumed && _jsxs('div', { role: 'group', 'aria-label': 'Weight unit used in this file', className: 'wpb-backup-unit-question', children: [
            _jsx('span', { children: "This file doesn't say whether weights are kg or lb." }),
            _jsx('div', { className: 'wpb-backup-unit-choices', children: ['kg', 'lb'].map(u =>
                _jsx(UiChoice, { 'data-csv-unit': u, selected: chosen === u, onClick: () => onUnit(u),
                    className: 'wpb-backup-unit', children: u }, u)) })
        ] }),
        !!summary.customCreated.length && _jsxs('div', { className: 'wpb-backup-csv-detail', children: [
            summary.customCreated.length, ' lift', summary.customCreated.length === 1 ? " isn't" : "s aren't",
            ' in the library and will be added as custom exercises: ', list(summary.customCreated), '.'
        ] }),
        !!summary.unmatched.length && _jsxs('div', { 'data-csv-unmatched': true, className: 'wpb-backup-csv-detail', children: [
            'Skipped, because the muscle they train is unclear: ', list(summary.unmatched.map(u => `${u.name} (${u.sets} set${u.sets === 1 ? '' : 's'})`)), '.'
        ] }),
        !!(summary.warmupsSkipped || summary.cardioSkipped) && _jsx('div', { className: 'wpb-backup-csv-detail', children: [
            summary.warmupsSkipped ? `${summary.warmupsSkipped} warm-up set${summary.warmupsSkipped === 1 ? '' : 's'} left out, as in workouts logged here` : '',
            summary.warmupsSkipped && summary.cardioSkipped ? '; ' : '',
            summary.cardioSkipped ? `${summary.cardioSkipped} cardio entr${summary.cardioSkipped === 1 ? 'y' : 'ies'} skipped` : '', '.'
        ].join('') })
    ] });
}

function RestorePreview({ preview, unit, csvUnit, onUnit }) {
    return _jsx('div', { role: 'status', className: 'wpb-backup-review', 'data-ok': preview.ok, children: preview.ok ? _jsxs(_Fragment, { children: [
        _jsx('strong', { children: preview.csv ? `Review your ${preview.csv.label} history` : 'Review before restoring' }),
        preview.csv && _jsx(CsvImportSummary, { summary: preview.csv, unit, csvUnit, onUnit }),
        _jsx('div', { className: 'wpb-backup-review-description', children: preview.csv
            ? 'Changes to this device after merging the imported workouts:' : 'Changes to this device after merging and checking the backup:' }),
        _jsxs('table', { 'aria-label': 'Backup merge impact', className: 'wpb-backup-impact', children: [
            _jsx('thead', { children: _jsxs('tr', { children: ['Records', 'Add', 'Update', 'Remove'].map(label =>
                _jsx('th', { scope: 'col', children: label }, label)) }) }),
            _jsx('tbody', { children: (preview.csv ? preview.impact.filter(row => row.key === 'history' || row.key === 'custom') : preview.impact).map(row =>
                _jsxs('tr', { 'data-backup-row': row.key, children: [
                    _jsx('th', { scope: 'row', children: row.label }),
                    ...[['Add', row.added], ['Update', row.updated], ['Remove', row.removed]].map(([label, count]) =>
                        _jsxs('td', { 'data-removals': label === 'Remove' && count > 0, children: [
                            _jsx('span', { className: 'wpb-backup-impact-label', 'aria-hidden': true, children: label }),
                            _jsx('span', { children: count })
                        ] }, label))
                ] }, row.key)) })
        ] }),
        _jsxs('div', { className: 'wpb-backup-review-note', children: [preview.incomingPreferences
            ? 'This backup is newer: matching preferences may change.' : 'This device is newer: current preferences take priority.',
            ' Matching records use the newest edit.'] }),
        !!preview.historyDropped && _jsxs('div', { role: 'alert', className: 'wpb-backup-review-warning', children: [
            preview.historyDropped, ' oldest workouts exceed the storage limit and will not be kept.'
        ] }),
        !!(preview.dropped || preview.skippedPrograms) && _jsxs('div', { className: 'wpb-backup-review-note', children: [
            preview.dropped, ' unknown exercise slots and ', preview.skippedPrograms, ' unsupported or empty programs will be skipped.'
        ] }),
        !!preview.draftConflicts?.length && _jsxs('div', { role: 'alert', className: 'wpb-backup-review-warning', children: [
            'Save or discard these drafts before restoring: ', preview.draftConflicts.join(', '), '. Your drafts have not changed.'
        ] }),
        _jsx('div', { className: 'wpb-backup-review-help', children: 'Removals can come from synced deletions or compatibility checks. Undo restores the state before this import and is available here until you close this panel or leave Settings.' })
    ] }) : preview.msg });
}

// Read-only continuous review is deliberately separate from the
// complete-library programming/activation actions. No approval or save
// callback is available to this panel.
// Explicit translation choices for a validated saved next-round edit.
 // Only a preview callback is available; neither the current source nor the
 // future queue is changed here. The engine revalidates all constraints.
function QueuedTranslationFields({options,choices:explicitChoices,onChange,disabled,onPreview,review}){
    const choices={...options.defaults,...explicitChoices,
        phaseWeeks:{...options.defaults?.phaseWeeks,...explicitChoices.phaseWeeks}};
    const fmt=s=>String(s).replaceAll('_',' ');
    const select=(label,value,items,change)=>_jsxs('label',{children:[label,
        _jsx(UiField,{as:'select',value,disabled,onChange:e=>change(e.target.value),children:[
            _jsx('option',{value:'',disabled:true,children:'Choose…'}),
            ...items.map(([v,t])=>_jsx('option',{value:v,children:t},v))]})]});
    const set=(key,value)=>onChange({...choices,[key]:value});
    const anchors=choices.anchors??[],phaseWeeks=choices.phaseWeeks??{};
    const setAnchor=(index,key,value)=>set('anchors',anchors.map((a,i)=>i===index?{...a,[key]:value,...(key==='lift'?{exerciseId:''}:{})}:a));
    const dayOptions=Array.from({length:options.days},(_,i)=>['d'+(i+1),'Day '+(i+1)]);
    const valid=options.splits.includes(choices.split)&&choices.volumeApproach&&choices.strengthStyle&&
        typeof choices.allowTricepsOnLower==='boolean'&&options.phases.length>0&&
        options.phases.every(p=>Number.isSafeInteger(phaseWeeks[p.phase])&&phaseWeeks[p.phase]>=p.minWeeks&&phaseWeeks[p.phase]<=p.maxWeeks)&&
        anchors.every(a=>a.lift&&a.dayId&&a.exerciseId&&a.role&&Number.isSafeInteger(a.sets)&&a.sets>=1&&a.sets<=8)&&
        options.lifts.every(l=>{const rows=anchors.filter(a=>a.lift===l.lift);return rows.length>0&&
            (l.frequency===null||rows.length===l.frequency)&&new Set(rows.map(a=>a.dayId)).size===rows.length&&
            rows.some(a=>a.role==='primary_strength')&&(!l.variant||rows.some(a=>a.exerciseId===l.variant));});
    return _jsxs('fieldset',{'data-initial-queued-translation':true,children:[
        _jsx('legend',{children:options.unchanged?'Review saved Auto Coach continuation':'Translate saved next round'}),
        _jsx('p',{children:fmt(options.goal)+' · '+options.days+' days per week · saved split '+fmt(options.sourceSplit)+'. Current training and the queue remain unchanged.'}),
        Object.keys(options.defaults??{}).length>0&&_jsx('p',{'data-automatic-renewal-defaults':true,children:'Compatible saved choices are preselected. Review the remaining choices and preview before approving.'}),
        select('Next-round split',choices.split??'',options.splits.map(id=>[id,fmt(id)]),v=>set('split',v)),
        select('Volume approach',choices.volumeApproach??'',[['minimalist','Minimalist'],['balanced','Balanced'],['high_volume','High volume']],v=>set('volumeApproach',v)),
        select('Strength style',choices.strengthStyle??'',[['straight_curve','Straight sets'],['top_backoff','Top set and backoffs']],v=>set('strengthStyle',v)),
        select('Triceps on lower days',choices.allowTricepsOnLower===undefined?'':String(choices.allowTricepsOnLower),[['true','Allow'],['false','Do not allow']],v=>set('allowTricepsOnLower',v==='true')),
        ...options.phases.map(p=>_jsx('div',{children:select(fmt(p.phase)+' weeks',String(phaseWeeks[p.phase]??''),
            Array.from({length:p.maxWeeks-p.minWeeks+1},(_,i)=>[String(p.minWeeks+i),String(p.minWeeks+i)]),
            v=>set('phaseWeeks',{...phaseWeeks,[p.phase]:Number(v)}))},p.phase)),
        ...options.lifts.map(l=>_jsx('p',{children:fmt(l.lift)+': '+(l.frequency??'reviewed')+' exposures'+(l.variant?' · required variant '+(l.exercises.find(e=>e.id===l.variant)?.name??fmt(l.variant)):'')},l.lift)),
        ...anchors.map((a,i)=>_jsxs('fieldset',{children:[
            _jsx('legend',{children:'Strength exposure '+(i+1)}),
            select('Lift',a.lift,options.lifts.map(l=>[l.lift,fmt(l.lift)]),v=>setAnchor(i,'lift',v)),
            select('Training day',a.dayId,dayOptions,v=>setAnchor(i,'dayId',v)),
            select('Exercise',a.exerciseId,(options.lifts.find(l=>l.lift===a.lift)?.exercises??[]).map(e=>[e.id,e.name]),v=>setAnchor(i,'exerciseId',v)),
            select('Role',a.role,[['primary_strength','Primary'],['secondary_strength','Secondary']],v=>setAnchor(i,'role',v)),
            select('Working sets',String(a.sets??''),Array.from({length:8},(_,j)=>[String(j+1),String(j+1)]),v=>setAnchor(i,'sets',Number(v))),
            _jsx(UiAction,{variant:'tonal',disabled,onClick:()=>set('anchors',anchors.filter((_,j)=>j!==i)),children:'Remove exposure'})
        ]},i)),
        options.lifts.length>0&&_jsx(UiAction,{variant:'tonal',disabled:disabled||anchors.length>=options.days*options.lifts.length,
            onClick:()=>set('anchors',[...anchors,{lift:'',dayId:'',exerciseId:'',role:'',sets:null}]),children:'Add strength exposure'}),
        _jsx(UiAction,{variant:'tonal',disabled:disabled||!valid,onClick:()=>onPreview({
            split:choices.split,volumeApproach:choices.volumeApproach,strengthStyle:choices.strengthStyle,
            allowTricepsOnLower:choices.allowTricepsOnLower,anchors,phases:options.phases.map(p=>({phase:p.phase,weeks:phaseWeeks[p.phase]}))
        }),children:'Preview saved next-round translation'}),
        review&&_jsxs('div',{role:'status','data-initial-queued-translation-result':true,children:review.status==='queued_renewal_review'?[
            _jsx('strong',{children:'Audited next-round preview · '+review.weeks.length+' weeks'}),
            _jsx('p',{children:fmt(review.preferenceManifest.goal)+' · '+fmt(review.preferenceManifest.split)+' · '+review.preferenceManifest.days+' days per week'}),
            _jsx('ul',{children:review.weeks.map((w,i)=>_jsx('li',{children:'Week '+(i+1)+' · '+fmt(w.phase)+' · '+w.workingSets+' working sets'},i))}),
            _jsx('p',{children:'Preview only. The completed round, independent preference and dose consent, and separate authority review are still required.'})
        ]:_jsx('p',{children:'Translation unresolved: '+fmt(review.reason??'review required')})})
    ]});
}

function ContinuousSourceReview({source,inventoryFingerprint,disabled,onReview,review,onArchive,onInvalidate,archived}){
    const [intent,setIntent]=useState({currentWeekMode:source.nextWorkout?.currentWeekMode==='include_remaining'&&source.kind==='program'?'':source.nextWorkout?.currentWeekMode??'',engineRirResolution:'',includeWarmups:source.savedWarmupChecklist??'',permissions:{volume:false,deload:false,exercises:false,split:false,phase:false,frequency:false}});
    const [seen,setSeen]=useState(false);
    const [queuedChoices,setQueuedChoices]=useState({});
    const [queuedDirty,setQueuedDirty]=useState(true);
    const mode=source.kind==='cycle'?'auto_coach':'guided';
    const change=(key,value)=>{setSeen(false);setQueuedChoices({});setQueuedDirty(true);onInvalidate?.();setIntent(old=>({...old,[key]:value}));};
    const select=(title,key,options)=>_jsxs('label',{children:[title,_jsx(UiField,{as:'select',value:intent[key],disabled,onChange:e=>change(key,e.target.value),children:[_jsx('option',{value:'',disabled:true,children:'Choose…'}),...options.map(([v,t])=>_jsx('option',{value:v,children:t},v))]})]});
    const current=seen?review:null;
    return _jsxs('details',{'data-continuous-source-review':source.id,children:[
        _jsx(UiSummary,{children:'Review continuous source · '+source.name+(source.current?' · Active':'')}),
        source.nextWorkout&&_jsx('p',{children:'Saved next workout: Week '+source.nextWorkout.week+' · '+source.nextWorkout.day+'. The review uses the saved training position.'}),
        _jsx('p',{children:'Preview only. Your current round, queued settings, saved history and current engine remain unchanged. A successful preview does not resolve the complete-library transfer.'}),
        _jsx('p',{children:mode==='guided'?'Endless maps to Guided continuous training.':'Saved Auto Coach maps to Auto Coach continuous training.'}),
        select('Current week','currentWeekMode',[['include_unstarted','Entire week is unstarted'],...(mode==='auto_coach'?[['include_remaining','Review remaining days']]:[])]),
        select('Engine effort ranges','engineRirResolution',[['upper','Use upper RIR (more reserve)'],['lower','Use lower RIR (less reserve)'],['exact_only','Require exact RIR']]),
        select('Warm-up checklist','includeWarmups',[['yes','Include'],['no','Do not include']]),
        _jsxs('fieldset',{children:[_jsx('legend',{children:'Reviewed coaching permissions'}),
            ...Object.keys(intent.permissions).map(k=>_jsxs('label',{children:[_jsx(UiField,{bare:true,type:'checkbox',checked:intent.permissions[k],disabled,onChange:e=>change('permissions',{...intent.permissions,[k]:e.target.checked})}), ' '+k]},k))]}),
        _jsxs('details',{children:[
            _jsx(UiSummary,{children:'Review archived prescription representations'}),
            ...[['manualRirMode','preserve_range','Preserve manually authored RIR ranges'],
                ['effortProfileMode','reviewed_profile','Review saved progressive RIR profiles'],
                ['techniqueMigrationMode','reviewed_replacement','Review supported replacement intensifier protocols'],
                ['advancedProgressionMode','reviewed_preservation','Preserve exact saved wave / e1RM intent'],
                ['repRangeMigrationMode','reviewed_preservation','Review supported archived incline rep-range exceptions']]
                .map(([k,v,label])=>_jsxs('label',{children:[_jsx(UiField,{bare:true,type:'checkbox',checked:intent[k]===v,disabled,onChange:e=>change(k,e.target.checked?v:undefined)}),' '+label]},k)),
            select('Saved exercise pair execution','pairMigrationMode',[['keep_supersets','Keep compatible alternating supersets'],['reviewed_sequential','Convert saved pairs to sequential pairs (A then B)']]),
            intent.pairMigrationMode==='reviewed_sequential'&&_jsx('p',{children:'Complete all sets of A before B. Preserve the saved dose and normal rest; no superset time savings. Longer sessions may require review.'}),
            _jsxs('label',{children:['Saved compatible pair transition seconds',_jsx(UiField,{type:'number',min:5,max:120,step:1,value:intent.pairTransitionSeconds??'',disabled,onChange:e=>change('pairTransitionSeconds',e.target.value)})]})
        ]}),
        _jsx(UiAction,{variant:'tonal',disabled:disabled||!intent.currentWeekMode||!intent.engineRirResolution||!intent.includeWarmups,onClick:()=>{
            setSeen(true);setQueuedDirty(true);onReview({kind:source.kind,sourceId:source.id,inventoryFingerprint,
                configuration:{schemaVersion:1,kind:'continuous',preset:mode,permissions:intent.permissions},
                currentWeekMode:intent.currentWeekMode,engineRirResolution:intent.engineRirResolution,
                includeWarmups:intent.includeWarmups==='yes',...Object.fromEntries(['manualRirMode','effortProfileMode','techniqueMigrationMode','advancedProgressionMode','repRangeMigrationMode'].filter(k=>intent[k]!==undefined).map(k=>[k,intent[k]])),
                ...(intent.pairMigrationMode==='reviewed_sequential'?{pairMigrationMode:'reviewed_sequential'}:{}),
                ...(intent.pairTransitionSeconds!==undefined&&intent.pairTransitionSeconds!==''?{pairTransitionSeconds:Number(intent.pairTransitionSeconds)}:{}),...(intent.currentWeekMode==='include_remaining'?{currentWeekTimeZone:Intl.DateTimeFormat().resolvedOptions().timeZone}:{})});
        },children:'Preview continuous source'}),
        current&&_jsxs('div',{role:'status','data-continuous-source-result':true,children:current.status==='initial_continuous_source_review'?[
            _jsx('strong',{children:current.weeks.length+' saved weeks reviewed · '+current.archivedHistoryCount+' archived history records'}),
            _jsx('p',{children:'Productive baseline: '+(current.productiveBaseline.workingSets??'Unresolved')+' working sets'}),
            _jsx('ul',{children:current.weeks.map(w=>_jsx('li',{children:'Week '+w.absoluteWeek+' · '+w.phase.replaceAll('_',' ')+' · '+w.workingSets+' sets · '+w.sessions+' sessions · '+w.minutes+' min'},w.absoluteWeek))}),
            _jsx('p',{children:'Queued settings: '+current.queuedPreferenceReview.status.replaceAll('_',' ')}),
            current.queuedTranslationOptions&&_jsx(QueuedTranslationFields,{options:current.queuedTranslationOptions,choices:queuedChoices,disabled,
                onChange:v=>{setQueuedChoices(v);setQueuedDirty(true);onInvalidate?.();},review:queuedDirty?null:current.queuedRenewalReview,
                onPreview:queuedRenewalChoices=>{setQueuedDirty(false);onInvalidate?.();onReview({...current.reviewedIntent,queuedRenewalChoices});}}),
            _jsx('ul',{children:current.renewalRequirements.map(r=>_jsx('li',{children:r.replaceAll('_',' ').toLowerCase()},r))}),
            _jsx('p',{children:'Transfer remains blocked. No training or history has been changed.'}),
            onArchive&&current.productiveBaseline.status==='renewal_baseline_review'&&(
                current.mode==='endless'&&current.queuedPreferenceReview.status==='no_queued_preferences'||
                current.mode==='auto_coach'&&!queuedDirty&&(current.unchangedRenewal||current.queuedPreferenceReview.status==='source_queue_validated')&&
                    current.queuedRenewalReview?.status==='queued_renewal_review'&&current.reviewedIntent?.queuedRenewalChoices!==undefined)&&
                _jsx(UiAction,{variant:'tonal',disabled:disabled||archived,onClick:()=>onArchive(current.reviewedIntent),children:archived?'Inactive archive selected':'Choose inactive archive for review'})
        ]:_jsx('p',{children:'Review unavailable: '+String(current.reason??'source requires review').replaceAll('_',' ').toLowerCase()})})
    ]});
}

// A readiness inventory is not a transfer approval or a backup. Read the
// persisted snapshot under the current app lease, and never initialize a
// rewrite workspace here. All unsupported dispositions remain visible.
export function EngineTransferInventory({isolated=false,onOpenTransferReview,readSettings,reviewAssembly,saveAssembly,onSaved,onBusyChange,readInventory=async()=> (await import('./legacy-transfer-readers.js')).readInventory(),
readContinuousSource=async request=> (await import('./legacy-transfer-readers.js')).readContinuousSource(request),
readProgramming=async request=> (await import('./legacy-transfer-readers.js')).readProgramming(request),
readContinuity=async request=> (await import('./legacy-transfer-readers.js')).readContinuity(request)}={}){
    const [result,setResult]=useState(null),[busy,setBusy]=useState(false);
    const [entryError,setEntryError]=useState(null),[continuousReviews,setContinuousReviews]=useState({});
    const [choices,setChoices]=useState({}),[programming,setProgramming]=useState(null);
    const [sharedEffort,setSharedEffort]=useState('');
    const [showTechnical,setShowTechnical]=useState(false);
    // Programming exceptions do not revoke automatic equipment preservation.
    // Only an explicit choice requests the legacy manual configuration UI.
    const [manualSettings,setManualSettings]=useState(false);
    const [pairDiagnostics,setPairDiagnostics]=useState([]);
    const [archiveDrafts,setArchiveDrafts]=useState(false);
    const [calendars,setCalendars]=useState({}),[continuity,setContinuity]=useState(null);
    const [reviewedIntent,setReviewedIntent]=useState(null);
    const [continuityIntent,setContinuityIntent]=useState(null),[settingsReview,setSettingsReview]=useState(null);
    const [settingsBusy,setSettingsBusy]=useState(false);
    const clearSettings=()=>{setContinuityIntent(null);setSettingsReview(null);setManualSettings(false);};
    const resetContinuity=()=>{setCalendars({});setContinuity(null);setReviewedIntent(null);clearSettings();};
    const chooseCalendar=(s,field,value)=>{
        setCalendars(old=>({...old,[sourceKey(s)]:{...old[sourceKey(s)],[field]:value}}));
        setContinuity(null);clearSettings();
    };
    const sourceKey=s=>JSON.stringify([s.kind,s.id]);
    const choose=(s,field,value)=>{
        setChoices(old=>({...old,[sourceKey(s)]:{...old[sourceKey(s)],[field]:value}}));
        setProgramming(null);resetContinuity();
    };
    const formatReason=s=>String(s??'').replaceAll('_',' ').toLowerCase();
    const select=(label,value,options,onChange)=>_jsxs('label',{children:[
        label,_jsx(UiField,{as:'select',value:value??'',disabled:busy||settingsBusy,onChange:e=>onChange(e.target.value),
            children:[_jsx('option',{value:'',disabled:true,children:'Choose…'}),...options.map(([v,t])=>_jsx('option',{value:v,children:t},v))]})
    ]});
    const preview=async(recommended=false)=>{
        if(running.current)return;
        running.current=true;setBusy(true);setShowTechnical(false);setProgramming(null);resetContinuity();
        const id=++request.current;
        try{
            const intent={inventoryFingerprint:result.inventoryFingerprint,choices:result.sources.map(s=>{
                const saved=choices[sourceKey(s)]??{};
                // Only prepare a read-only proposal. The same exact source,
                // prescription, authority and assembly checks still apply.
                const c=recommended&&saved.disposition==='migrate_suffix'?{
                    ...saved,engineRirResolution:saved.engineRirResolution||'upper',
                    includeWarmups:saved.includeWarmups||s.savedWarmupChecklist||'yes',
                    manualRirMode:saved.manualRirMode??'preserve_range',
                    effortProfileMode:saved.effortProfileMode??'reviewed_profile',
                    techniqueMigrationMode:saved.techniqueMigrationMode??'reviewed_replacement',
                    advancedProgressionMode:saved.advancedProgressionMode??'reviewed_preservation',
                    repRangeMigrationMode:saved.repRangeMigrationMode??'reviewed_preservation'
                }:saved;
                if(c.disposition==='migrate_continuous_rehearsal')return structuredClone(c);
                const {manualRirMode,effortProfileMode,techniqueMigrationMode,advancedProgressionMode,repRangeMigrationMode,pairTransitionSeconds,...ordinary}=c;
                return {kind:s.kind,sourceId:s.id,...ordinary,...(c.disposition==='migrate_suffix'?{
                    ...(manualRirMode==='preserve_range'?{manualRirMode}:{}),
                    ...(effortProfileMode==='reviewed_profile'?{effortProfileMode}:{}),
                    ...(techniqueMigrationMode==='reviewed_replacement'?{techniqueMigrationMode}:{}),
                    ...(advancedProgressionMode==='reviewed_preservation'?{advancedProgressionMode}:{}),
                    ...(repRangeMigrationMode==='reviewed_preservation'?{repRangeMigrationMode}:{}),
                    ...(pairTransitionSeconds!==undefined&&pairTransitionSeconds!==''?{pairTransitionSeconds:Number(pairTransitionSeconds)}:{}),
                    includeWarmups:c.includeWarmups==='yes',...(c.currentWeekMode==='include_remaining'?{
                        currentWeekTimeZone:Intl.DateTimeFormat().resolvedOptions().timeZone}: {})
                }:{})};
            }).map(c=>archiveDrafts&&result.draftCount?{...c,archiveDraftIds:[...result.draftIds]}:c)};
            const r=await readProgramming(intent);
            if(request.current===id){setProgramming(r);setReviewedIntent(intent);
                setPairDiagnostics(r?.status==='initial_transfer_programming_review'?r.sources.filter(s=>s.status==='source_unresolved'&&s.pairIssue):[]);
                if(recommended){
                    setChoices(old=>Object.fromEntries(result.sources.map(s=>{
                        const q=intent.choices.find(x=>x.kind===s.kind&&x.sourceId===s.id);
                        return [sourceKey(s),q?.disposition==='migrate_suffix'?{...old[sourceKey(s)],...q,includeWarmups:q.includeWarmups?'yes':'no'}:old[sourceKey(s)]];
                    })));
                    if(r?.status==='initial_transfer_programming_review'&&r.unresolvedSources===0){
                        const d=new Date(),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
                        const sourceCalendars=r.sources.filter(s=>s.status==='suffix_reviewed').map(s=>({kind:s.kind,sourceId:s.id,mode:'flexible'}));
                        setCalendars(Object.fromEntries(sourceCalendars.map(s=>[sourceKey({kind:s.kind,id:s.sourceId}),{mode:s.mode}])));
                        const input={...intent,programmingFingerprint:r.reviewFingerprint,today,sourceCalendars};
                        const c=await readContinuity(input);
                        if(request.current===id){
                            setContinuity(c);
                            if(c.status==='initial_transfer_continuity_review'){
                                const next={...input,continuityFingerprint:c.reviewFingerprint};setContinuityIntent(next);
                                if(isolated&&readSettings){const settings=await readSettings(next);if(request.current===id)setSettingsReview(settings);}
                            }
                        }
                    }
                }
            }
        }catch{if(request.current===id)setProgramming({status:'unavailable',reason:'Programming review could not be read.'});}
        finally{if(request.current===id){running.current=false;setBusy(false);}}
    };
    const reviewCalendar=async()=>{
        if(running.current||!reviewedIntent)return;
        running.current=true;setBusy(true);setContinuity(null);clearSettings();
        const id=++request.current;
        try{
            const d=new Date(),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
            const sourceCalendars=programming.sources.filter(s=>s.status==='suffix_reviewed').map(s=>{
                const c=calendars[sourceKey(s)];
                return {kind:s.kind,sourceId:s.id,mode:c.mode,...(c.mode==='strict'?{anchorDate:c.anchorDate}:{})};
            });
            const input={...reviewedIntent,programmingFingerprint:programming.reviewFingerprint,today,sourceCalendars};
            const r=await readContinuity(input);
            if(request.current===id){setContinuity(r);if(r.status==='initial_transfer_continuity_review')setContinuityIntent({...input,continuityFingerprint:r.reviewFingerprint});}
        }catch{if(request.current===id)setContinuity({status:'unavailable',reason:'Calendar review could not be read.'});}
        finally{if(request.current===id){running.current=false;setBusy(false);}}
    };
    const reviewSettings=async()=>{
        if(running.current||settingsBusy||!continuityIntent||!readSettings)return;
        running.current=true;setBusy(true);setSettingsReview(null);
        const id=++request.current;
        try{
            const r=await readSettings(continuityIntent);
            if(request.current===id)setSettingsReview(r);
        }catch{if(request.current===id)setSettingsReview({status:'unavailable',reason:'Settings review could not be read.'});}
        finally{if(request.current===id){running.current=false;setBusy(false);}}
    };
    const request=useRef(0),running=useRef(false);
    useEffect(()=>{onBusyChange?.(busy||settingsBusy);return ()=>onBusyChange?.(false);},[busy,settingsBusy,onBusyChange]);
    useEffect(()=>()=>{request.current++;running.current=false;},[]);
    const previewContinuous=async intent=>{
        if(running.current||settingsBusy||result?.inventoryFingerprint!==intent.inventoryFingerprint)return;
        const key=sourceKey({kind:intent.kind,id:intent.sourceId});
        running.current=true;setBusy(true);setContinuousReviews(old=>({...old,[key]:null}));
        const id=++request.current;
        try{const r=await readContinuousSource(intent);if(request.current===id)setContinuousReviews(old=>({...old,[key]:{...r,reviewedIntent:structuredClone(intent)}}));}
        catch{if(request.current===id)setContinuousReviews(old=>({...old,[key]:{status:'unavailable',reason:'Continuous source review could not be read.'}}));}
        finally{if(request.current===id){running.current=false;setBusy(false);}}
    };
    const review=async()=>{
        if(running.current)return;
        running.current=true;setBusy(true);setResult(null);setContinuousReviews({});setChoices({});setSharedEffort('');setArchiveDrafts(false);setPairDiagnostics([]);setProgramming(null);setShowTechnical(false);resetContinuity();
        const id=++request.current;
        try{
            const r=await readInventory();
            if(request.current===id){
                if(r?.status==='initial_transfer_inventory_ready'){
                    const sources=[...r.sources].sort((a,b)=>Number(b.current)-Number(a.current));
                    setChoices(Object.fromEntries(sources.filter(s=>s.completedArchiveReady||!s.issues.length&&s.nextWorkout).map(s=>[sourceKey(s),s.completedArchiveReady?
                        {disposition:'archive_completed_cycle'}:{
                        disposition:'migrate_suffix',currentWeekMode:s.nextWorkout.currentWeekMode,...(s.savedWarmupChecklist?{includeWarmups:s.savedWarmupChecklist}:{})
                    }])));
                    setResult({...r,sources});
                }else setResult(r);
            }
        }catch{
            if(request.current===id)setResult({status:'unavailable',reason:'Inventory could not be read.'});
        }finally{if(request.current===id){running.current=false;setBusy(false);}}
    };
    const ready=result?.status==='initial_transfer_inventory_ready';
    const supportedContinuous=s=>s.kind==='program'&&s.issues.includes('ENDLESS_WAVE_CONTINUATION_REQUIRES_REVIEW')||
        s.kind==='cycle'&&s.issues.length===1&&s.issues[0]==='AUTO_COACH_CONTINUATION_REQUIRES_REVIEW';
    const eligibleInventory=ready&&result.blockers.every(b=>b.reason==='LEGACY_UNSAVED_PROGRAM_DRAFTS'||
        b.reason==='LEGACY_SOURCE_REQUIRES_REVIEW'&&result.sources.some(s=>s.kind===b.kind&&s.id===b.id&&(supportedContinuous(s)||s.inactiveArchiveReady||s.programArchiveReady)));
    const canPreview=eligibleInventory&&(!result.draftCount||archiveDrafts)&&result.sources.length>0&&result.sources.every(s=>{
        const c=choices[sourceKey(s)];
        return c?.disposition==='migrate_continuous_rehearsal'&&c.acceptInactiveSourceArchive===true||
            c?.disposition==='archive_completed_cycle'&&s.kind==='cycle'||
            c?.disposition==='archive_incompatible_inactive_cycle'&&s.inactiveArchiveReady===true||
            c?.disposition==='archive_inactive_program'&&s.programArchiveReady===true||
            c?.disposition==='migrate_suffix'&&c.currentWeekMode&&c.engineRirResolution&&c.includeWarmups;
    });
    const canRecommend=eligibleInventory&&(!result.draftCount||archiveDrafts)&&result.sources.length>0&&result.sources.every(s=>{
        const c=choices[sourceKey(s)];
        return c?.disposition==='migrate_suffix'&&c.currentWeekMode||
            c?.disposition==='archive_completed_cycle'&&s.kind==='cycle'||
            c?.disposition==='archive_incompatible_inactive_cycle'&&s.inactiveArchiveReady===true||
            c?.disposition==='archive_inactive_program'&&s.programArchiveReady===true||
            c?.disposition==='migrate_continuous_rehearsal'&&c.acceptInactiveSourceArchive===true;
    });
    const calendarReady=programming?.status==='initial_transfer_programming_review'&&programming.unresolvedSources===0&&reviewedIntent;
    const calendarSources=calendarReady?programming.sources.filter(s=>s.status==='suffix_reviewed'):[];
    const canReviewCalendar=calendarReady&&calendarSources.every(s=>{
        const c=calendars[sourceKey(s)];
        return c?.mode==='flexible'||c?.mode==='strict'&&c.anchorDate;
    });
    const reviewLocked=busy||settingsBusy;
    const compatibleSources=ready?result.sources.filter(s=>!s.issues.length&&choices[sourceKey(s)]?.disposition==='migrate_suffix'):[];
    const fillEffort=value=>{
        setSharedEffort(value);
        // The athlete selects the common translation; do not overwrite
        // individual explicit decisions or apply it to unresolved sources.
        setChoices(old=>{
            const next={...old};
            for(const s of compatibleSources){
                const k=sourceKey(s),c=next[k];
                if(c&&!c.engineRirResolution)next[k]={...c,engineRirResolution:value};
            }
            return next;
        });
        setProgramming(null);resetContinuity();
    };
    if(isolated&&!showTechnical&&settingsReview?.status==='initial_transfer_settings_review'&&continuityIntent&&reviewAssembly&&saveAssembly)
        return _jsxs('div',{className:'wpb-backup-device-note','data-engine-transfer-inventory':true,'data-compact-upgrade-review':true,children:[
            _jsx('h2',{children:'Your upgrade is almost ready'}),
            _jsx('p',{children:'Your saved programs, workout history and compatible training settings will carry over. You only need to check details we cannot safely fill in for you.'}),
            _jsx('p',{'data-transfer-continuity-review':true,children:'Next workout continuity verified'}),
            _jsx(InitialTransferSettingsPanel,{review:settingsReview,continuityIntent,reviewAssembly,saveAssembly,onSaved,onBusyChange:setSettingsBusy,automaticReview:!manualSettings},settingsReview.reviewFingerprint+':'+manualSettings),
            _jsx(UiAction,{variant:'text',disabled:reviewLocked,onClick:()=>setManualSettings(x=>!x),children:manualSettings?'Use automatic equipment transfer':'Configure equipment manually instead'}),
            _jsx(UiAction,{variant:'text',disabled:reviewLocked,onClick:()=>setShowTechnical(true),children:'Inspect detailed review'}),
            _jsx(UiAction,{variant:'text',disabled:reviewLocked,onClick:review,children:'Review again'})
        ]});
    return _jsxs('div',{className:'wpb-backup-device-note','data-engine-transfer-inventory':true,children:[
        _jsx('strong',{children:isolated?'Review your upgrade':'Training engine'}),
        _jsx('p',{children:isolated?'We will check your saved training and show you anything that needs your input. Nothing changes until you approve the upgrade.':'A newer training engine is available. Review what will carry over before you switch.'}),
        _jsxs('div',{'data-engine-compatibility-boundary':true,children:[
            _jsx('strong',{children:isolated?'Transfer review — training paused':'Legacy compatibility mode'}),
            _jsx('p',{children:'You are still using the previous training engine. Its existing limits, including peak-week taper and accessory set distribution, remain until you approve the upgrade.'}),
            _jsx('p',{children:'Keep a separate backup before upgrading. Anything that cannot carry over stays in your original saved data. After switching, new workouts are saved by the new engine, and recovery uses the upgraded data.'})
        ]}),
        !isolated&&onOpenTransferReview&&_jsx(UiAction,{variant:'primary',disabled:busy,onClick:async()=>{
            if(running.current)return;
            running.current=true;setBusy(true);setEntryError(null);
            const id=++request.current;
            try{
                const r=await onOpenTransferReview();
                if(request.current===id&&!r?.ok)setEntryError(r?.msg??'Transfer review could not open.');
            }catch{if(request.current===id)setEntryError('Transfer review could not open.');}
            finally{if(request.current===id){running.current=false;setBusy(false);}}
        },children:'Review engine upgrade'}),
        entryError&&_jsx('p',{role:'alert',children:entryError}),
        (isolated||!onOpenTransferReview)&&_jsx(UiAction,{variant:'primary',disabled:reviewLocked,onClick:review,children:busy?'Reviewing saved training…':result?'Review again':'Review saved training'}),
        result&&_jsxs('div',{role:'status',className:'wpb-backup-review',children:ready?[
            _jsx('strong',{children:result.sources.length+' saved training sources · '+result.history.total+' history records'}),
            _jsx('p',{children:result.gymCount+' gyms · '+result.customExerciseCount+' custom exercises · '+result.draftCount+' drafts'}),
            result.sources.find(s=>s.current)&&_jsxs('section',{'data-transfer-active-source':true,children:[
                _jsx('h3',{children:'Your active training'}),
                _jsx('strong',{children:result.sources.find(s=>s.current).name}),
                result.sources.find(s=>s.current).nextWorkout&&_jsx('p',{children:'Next: Week '+result.sources.find(s=>s.current).nextWorkout.week+' · '+result.sources.find(s=>s.current).nextWorkout.day}),
                _jsx('p',{children:'Your saved workouts and current position will be checked before any transfer.'})
            ]}),
            result.sources.some(s=>s.renewalKind==='unchanged_auto_coach')&&_jsxs('section',{'data-transfer-activation-blocker':true,role:'alert',children:[
                _jsx('h3',{children:'Saved Auto Coach continuation'}),
                _jsx('p',{children:'These cycles use their existing next-round preferences: '+result.sources.filter(s=>s.renewalKind==='unchanged_auto_coach').map(s=>s.name).join(', ')+'. Review the saved continuation without inventing a queued edit.'}),
                _jsx('p',{children:'The existing round and original training remain protected until the full upgrade is approved.'})
            ]}),
            _jsx('ul',{children:result.sources.map(s=>_jsxs('li',{children:[
                s.name+' · '+s.kind+(s.current?' · Current':''),
                ' · '+s.programCount+' program'+(s.programCount===1?'':'s'),
                s.issues.length?_jsx('p',{children:'Needs review: '+s.issues.map(x=>x.replaceAll('_',' ').toLowerCase()).join('; ')}):null
            ]},s.kind+':'+s.id))}),
            result.history.deletedOrUnknownSource>0&&_jsx('p',{children:result.history.deletedOrUnknownSource+' history records reference deleted or unknown programs and require archive preservation.'}),
            result.blockers.length>0&&_jsx('ul',{children:result.blockers.map((b,i)=>_jsx('li',{children:b.reason.replaceAll('_',' ').toLowerCase()},i))}),
            ...result.sources.filter(s=>s.issues.some(i=>['AUTO_COACH_CONTINUATION_REQUIRES_REVIEW','ENDLESS_WAVE_CONTINUATION_REQUIRES_REVIEW'].includes(i)))
                .map(s=>_jsx(ContinuousSourceReview,{source:s,inventoryFingerprint:result.inventoryFingerprint,disabled:reviewLocked,onReview:previewContinuous,review:continuousReviews[sourceKey(s)],
                    ...(eligibleInventory&&supportedContinuous(s)?{archived:choices[sourceKey(s)]?.disposition==='migrate_continuous_rehearsal',
                        onArchive:intent=>{if(!intent)return;const {inventoryFingerprint:unused,...choice}=intent;setChoices(old=>({...old,[sourceKey(s)]:{...choice,disposition:'migrate_continuous_rehearsal',acceptInactiveSourceArchive:true}}));setProgramming(null);resetContinuity();},
                        onInvalidate:()=>{setChoices(old=>({...old,[sourceKey(s)]:undefined}));setProgramming(null);resetContinuity();}}:{})},sourceKey(s)+result.inventoryFingerprint)),
            eligibleInventory&&result.sources.length>0&&_jsxs('div',{children:[
                _jsx('h3',{children:'Review remaining programming'}),
                _jsx('p',{children:'Recommended: keep compatible sets, reps and other training targets. We use your saved workouts to interpret older Auto progression settings. If an effort range needs one target, we choose the easier end (more reps left in reserve). We keep your warm-up preference, or include warm-ups if none is saved, and use flexible scheduling. You can review the result before anything changes.'}),
                _jsx(UiAction,{variant:'primary',disabled:reviewLocked||!canRecommend,onClick:()=>preview(true),children:'Review recommended upgrade'}),
                result.draftCount>0&&_jsxs('section',{'data-draft-archive-choice':true,children:[
                    _jsx('h4',{children:'Keep your unsaved drafts'}),
                    _jsx('p',{children:'Preserve '+result.draftCount+' draft(s) in the original training archive and encrypted backup. Continue from the saved program, not the unsaved edits. Drafts remain readable but cannot issue workouts.'}),
                    _jsxs('label',{children:[_jsx(UiField,{bare:true,type:'checkbox',checked:archiveDrafts,disabled:reviewLocked,onChange:e=>{setArchiveDrafts(e.target.checked);setProgramming(null);resetContinuity();}}),' Keep original drafts and continue from saved training']})
                ]}),
                _jsx('p',{children:'Your current program appears first. Your saved week, workout and warm-up preferences are selected where available. You can review effort and warm-up choices before continuing. This is only a preview.'}),
                compatibleSources.length>0&&_jsxs('section',{'data-shared-transfer-effort':true,children:[
                    _jsx('h4',{children:'Use one effort setting for compatible plans'}),
                    _jsx('p',{children:'If a saved effort range needs one target, choose how hard the sets should be. Your existing choices are kept; you can adjust each plan below.'}),
                    select('Default effort for unreviewed plans',sharedEffort,[['upper','More reserve (upper RIR)'],['lower','Less reserve (lower RIR)'],['exact_only','Require exact RIR']],fillEffort)
                ]}),
                ...result.sources.map(s=>{
                    const c=choices[sourceKey(s)]??{};
                    if(s.inactiveArchiveReady&&!supportedContinuous(s))return _jsxs('fieldset',{children:[
                        _jsx('legend',{children:s.name}),
                        _jsx('p',{children:'This inactive cycle cannot safely run in the new engine. Preserve its exact original plans, history and settings in the archive and encrypted backup. It will not be deleted or issue workouts.'}),
                        _jsxs('label',{children:[_jsx(UiField,{bare:true,type:'checkbox',checked:c.disposition==='archive_incompatible_inactive_cycle',disabled:reviewLocked,onChange:e=>choose(s,'disposition',e.target.checked?'archive_incompatible_inactive_cycle':'')}),' Keep '+s.name+' as an inactive archive']})
                    ]},sourceKey(s));
                    if(s.programArchiveReady&&(s.hiddenQuickWorkout||s.issues.length&&!supportedContinuous(s)))return _jsxs('fieldset',{'data-program-archive-source':s.id,children:[
                        _jsx('legend',{children:s.name}),
                        _jsx('p',{children:s.hiddenQuickWorkout?'A saved quick workout that your library no longer shows. Keep it and its history in the archive and encrypted backup; it will not become a training plan.':
                            'This inactive program cannot carry over to the new engine. Keep its exact original plan and history in the archive and encrypted backup. It will not be deleted or issue workouts.'}),
                        _jsxs('label',{children:[_jsx(UiField,{bare:true,type:'checkbox',checked:c.disposition==='archive_inactive_program',disabled:reviewLocked,onChange:e=>choose(s,'disposition',e.target.checked?'archive_inactive_program':undefined)}),' Keep in archive only']})
                    ]},sourceKey(s));
                    if(supportedContinuous(s))return _jsxs('fieldset',{children:[_jsx('legend',{children:s.name}),_jsx('p',{children:c.disposition==='migrate_continuous_rehearsal'?'Inactive archive selected. Activation remains blocked.':'Review the continuous source above and explicitly choose its inactive archive.'})]},sourceKey(s));
                    return _jsxs('fieldset',{children:[
                        _jsx('legend',{children:s.name+(s.current?' · Active':'')}),
                        s.nextWorkout&&_jsx('p',{children:'Saved next workout: Week '+s.nextWorkout.week+' · '+s.nextWorkout.day}),
                        s.completedArchiveReady&&_jsx('p',{'data-completed-archive-default':true,children:'Completed inactive cycle — keep the original program and its history in the archive. No new training cycle is created.'}),
                        select('Source disposition',c.disposition,[['migrate_suffix','Preserve remaining training'],...(s.kind==='cycle'?[['archive_completed_cycle','Archive completed inactive cycle']]:[]),
                            ...(s.kind==='program'&&s.programArchiveReady?[['archive_inactive_program','Keep in archive only']]:[])],v=>choose(s,'disposition',v)),
                        c.disposition==='migrate_suffix'&&_jsxs(_Fragment,{children:[
                            select('Current week',c.currentWeekMode,[['include_unstarted','Entire week is unstarted'],['include_remaining','Keep recorded sessions; review remaining days']],v=>choose(s,'currentWeekMode',v)),
                            select('Engine effort ranges',c.engineRirResolution,[['upper','Use upper RIR (more reserve)'],['lower','Use lower RIR (less reserve)'],['exact_only','Require exact RIR']],v=>choose(s,'engineRirResolution',v)),
                            select('Warm-up checklist',c.includeWarmups,[['yes','Include'],['no','Do not include']],v=>choose(s,'includeWarmups',v)),
                            _jsxs('details',{children:[
                                _jsx(UiSummary,{children:'Advanced saved prescriptions'}),
                                _jsx('p',{children:'Leave unsupported representations blocked unless you explicitly review the supported equivalent. The preview will show changes; saved actuals stay archived.'}),
                                _jsxs('label',{children:[_jsx(UiField,{bare:true,type:'checkbox',checked:c.manualRirMode==='preserve_range',disabled:reviewLocked,onChange:e=>choose(s,'manualRirMode',e.target.checked?'preserve_range':undefined)}),' Preserve manually authored RIR ranges']}),
                                _jsxs('label',{children:[_jsx(UiField,{bare:true,type:'checkbox',checked:c.effortProfileMode==='reviewed_profile',disabled:reviewLocked,onChange:e=>choose(s,'effortProfileMode',e.target.checked?'reviewed_profile':undefined)}),' Review saved progressive RIR effort profiles']}),
                                _jsxs('label',{children:[_jsx(UiField,{bare:true,type:'checkbox',checked:c.techniqueMigrationMode==='reviewed_replacement',disabled:reviewLocked,onChange:e=>choose(s,'techniqueMigrationMode',e.target.checked?'reviewed_replacement':undefined)}),' Review supported replacement intensifier protocols']}),
                                _jsxs('label',{children:[_jsx(UiField,{bare:true,type:'checkbox',checked:c.advancedProgressionMode==='reviewed_preservation',disabled:reviewLocked,onChange:e=>choose(s,'advancedProgressionMode',e.target.checked?'reviewed_preservation':undefined)}),' Review saved Auto, wave / e1RM progression; starting loads require review']}),
                                _jsxs('label',{children:[_jsx(UiField,{bare:true,type:'checkbox',checked:c.repRangeMigrationMode==='reviewed_preservation',disabled:reviewLocked,onChange:e=>choose(s,'repRangeMigrationMode',e.target.checked?'reviewed_preservation':undefined)}),' Preserve supported saved rep-range exceptions']}),
                                select('Saved exercise pair execution',c.pairMigrationMode??'keep_supersets',[['keep_supersets','Keep compatible alternating supersets'],['reviewed_sequential','Convert saved pairs to sequential pairs (A then B)']],v=>choose(s,'pairMigrationMode',v==='keep_supersets'?undefined:v)),
                                c.pairMigrationMode==='reviewed_sequential'&&_jsx('p',{children:'Complete every working set of A before B. Keep each exercise’s saved sets, reps, effort and rest. No superset time savings; longer sessions may require further review. Ordinary compound and isolation pairs can be converted; advanced prescriptions may need additional review.'}),
                                _jsxs('label',{children:['Saved pair review: transition seconds for compatible supersets',_jsx(UiField,{type:'number',min:5,max:120,step:1,value:c.pairTransitionSeconds??'',disabled:reviewLocked,onChange:e=>choose(s,'pairTransitionSeconds',e.target.value)})]})
                            ]})
                        ]})
                    ]},sourceKey(s));
                }),
                ...pairDiagnostics.filter(s=>choices[sourceKey(s)]?.disposition==='migrate_suffix').map(s=>_jsxs('div',{'data-transfer-pair-diagnostic':true,children:[
                    _jsx('h4',{children:result.sources.find(x=>sourceKey(x)===sourceKey(s))?.name??s.id}),
                    _jsx('p',{children:'Saved pair in original week '+s.pairIssue.week+' · '+s.pairIssue.day+(s.pairIssue.pairId?' · '+s.pairIssue.pairId:'')}),
                    _jsx('p',{children:programming?'Blocked: '+formatReason(s.pairIssue.reason):'Timing edited — review candidate programming again before continuing.'}),
                    select('Saved exercise pair execution',choices[sourceKey(s)]?.pairMigrationMode??'keep_supersets',[['keep_supersets','Keep compatible alternating supersets'],['reviewed_sequential','Convert saved pairs to sequential pairs (A then B)']],v=>choose(s,'pairMigrationMode',v==='keep_supersets'?undefined:v)),
                    choices[sourceKey(s)]?.pairMigrationMode==='reviewed_sequential'&&_jsx('p',{children:'Complete all sets of A, then B. Full prescribed rest and dose remain; the new time estimate is reviewed before transfer.'}),
                    ...(s.pairIssue.rows??[]).map(row=>_jsxs('div',{children:[
                        _jsx('strong',{children:row.exerciseId+' · '+row.sets+' sets'}),
                        _jsx('p',{children:row.reasons.map(formatReason).join('; ')}),
                        row.reasons.includes('PRESERVE_MANUAL_RIR_RANGE')&&_jsx(UiAction,{variant:'tonal',disabled:reviewLocked,
                            onClick:()=>choose(s,'manualRirMode','preserve_range'),children:'Preserve saved manual RIR range'}),
                        row.reasons.includes('REVIEW_SAVED_EFFORT_PROFILE')&&_jsx(UiAction,{variant:'tonal',disabled:reviewLocked,
                            onClick:()=>choose(s,'effortProfileMode','reviewed_profile'),children:'Review saved progressive RIR'}),
                        row.reasons.includes('PAIRED_ADVANCED_PROGRESSION_REVIEW_REQUIRED')&&_jsx(UiAction,{variant:'tonal',disabled:reviewLocked,
                            onClick:()=>choose(s,'advancedProgressionMode','reviewed_preservation'),children:'Review saved advanced progression'}),
                        row.reasons.includes('REVIEW_SAVED_INTENSIFIER')&&_jsx(UiAction,{variant:'tonal',disabled:reviewLocked,
                            onClick:()=>choose(s,'techniqueMigrationMode','reviewed_replacement'),children:'Review saved intensifier'})
                    ]},row.slotId)),
                    s.pairIssue.reason==='LEGACY_PAIR_REVIEW_REQUIRED'&&choices[sourceKey(s)]?.pairMigrationMode!=='reviewed_sequential'?_jsxs('div',{children:[
                        _jsx('p',{children:'Enter your actual transition time. A prohibited or incompatible pair stays blocked.'}),
                        _jsxs('label',{children:['Transition seconds (5–120)',_jsx(UiField,{type:'number',min:5,max:120,step:1,
                            value:choices[sourceKey(s)]?.pairTransitionSeconds??'',disabled:reviewLocked,
                            onChange:e=>choose(s,'pairTransitionSeconds',e.target.value)})]})
                    ]}):_jsx('p',{children:'This pair needs a compatible reviewed representation. No pair or working sets have been removed.'})
                ]},sourceKey(s))),
                _jsx(UiAction,{variant:'tonal',disabled:reviewLocked||!canPreview,onClick:()=>preview(false),children:'Review candidate programming'}),
                programming&&_jsxs('div',{'data-transfer-programming-review':true,children:programming.status==='initial_transfer_programming_review'?[
                    _jsx('strong',{children:programming.reviewedSources+' reviewed · '+programming.unresolvedSources+' unresolved'}),
                    ...programming.sources.map(s=>_jsxs('div',{children:[
                        _jsx('h4',{children:result.sources.find(x=>sourceKey(x)===sourceKey(s))?.name??s.id}),
                        s.status==='source_unresolved'?_jsxs('div',{role:'alert',children:[
                            _jsx('p',{children:'Blocked: '+[s.reason,...(s.scopeReasons?.length?s.scopeReasons:s.detailReason?[s.detailReason]:[])].map(formatReason).join(' — ')}),
                            s.prescriptionIssue&&_jsxs('div',{'data-transfer-prescription-diagnostic':true,children:[
                                _jsx('p',{children:'Saved prescription'+(s.prescriptionIssue.week?' in original week '+s.prescriptionIssue.week:'')+(s.prescriptionIssue.exerciseId?' · '+s.prescriptionIssue.exerciseId:'')}),
                                _jsx('ul',{children:s.prescriptionIssue.blockers.map(code=>_jsx('li',{children:formatReason(code)},code))}),
                                _jsx('p',{children:'Try the recommended read-only review to include supported saved prescriptions. If the review still blocks, the listed prescription needs a compatible representation. Your original training remains unchanged.'}),
                                _jsx(UiAction,{variant:'tonal',disabled:reviewLocked||!canRecommend,onClick:()=>preview(true),children:'Review recommended upgrade'})
                            ]}),
                            s.techniqueIssue&&_jsxs('div',{'data-transfer-technique-diagnostic':true,children:[
                                _jsx('p',{children:'Saved optional technique'+(s.techniqueIssue.week?' in original week '+s.techniqueIssue.week:'')+(s.techniqueIssue.exerciseId?' · '+s.techniqueIssue.exerciseId:s.techniqueIssue.slot?' · '+s.techniqueIssue.slot:'')+(s.techniqueIssue.type?' · '+formatReason(s.techniqueIssue.type):'')}),
                                _jsx('p',{children:'The original technique is retained. The upgrade cannot silently remove a technique or override a manually authored prescription.'})
                            ]}),
                            s.scopeReasons?.some(x=>x.startsWith('PARTIAL_WEEK_')||x.includes('WEEK_HAS_LEGACY_ACTIVITY'))&&_jsx('p',{children:'The saved workout history and next-workout position must agree. Your recorded sessions are protected; changing the effort or pair settings will not resolve a scope conflict. Copy the exact reason above when reporting the issue.'}),

                        ]}):
                        ['completed_cycle_archived','inactive_cycle_archived','inactive_program_archived'].includes(s.status)?_jsx('p',{children:s.status==='inactive_program_archived'?'Inactive program: preserved in archive only':'Inactive cycle: preserved in archive only'}):
                        _jsxs('div',{children:[
                            _jsx('p',{children:s.continuousRehearsal?'Inactive continuous archive · '+s.representationChanges+' representation changes · activation blocked':s.protectedThrough+' earlier weeks protected · '+s.representationChanges+' representation changes'}),
                            s.preservedRepresentations?.length>0&&_jsxs('details',{'data-preserved-advanced-representations':true,children:[
                                _jsx(UiSummary,{children:s.preservedRepresentations.length+' preserved prescription representations'}),
                                _jsx('ul',{children:s.preservedRepresentations.map((c,i)=>_jsx('li',{children:'Original week '+c.legacyWeek+' · '+c.slotId+' · '+c.field+': '+JSON.stringify(c.value)},i))})
                            ]}),
                            s.representationDetails?.length>0&&_jsxs('details',{children:[
                                _jsx(UiSummary,{children:'Inspect exact representation changes'}),
                                _jsx('ul',{children:s.representationDetails.map((c,i)=>_jsxs('li',{children:[
                                    'Original week '+c.legacyWeek+' · '+(c.slotId??c.dayId??'session')+' · '+formatReason(c.field),
                                    c.before!==undefined&&_jsx('div',{children:'Saved: '+JSON.stringify(c.before)}),
                                    c.after!==undefined&&_jsx('div',{children:'Replacement: '+JSON.stringify(c.after)}),
                                    c.incumbentAutoMethod&&_jsx('div',{children:'Previous Auto resolution: '+c.incumbentAutoMethod+'; role-compatible method proposed for your review.'}),
                                    c.transitionSeconds!==undefined&&_jsx('div',{children:'Transition '+c.transitionSeconds+'s · saved clock overlap '+c.legacySavings+'s → reviewed overlap '+c.rewriteSavings+'s'}),
                                    c.orderedSequences?.length>0&&_jsxs('div',{'data-authored-finisher-review':true,children:[
                                        _jsx('strong',{children:'Authored finisher: Hammer curl → Reverse EZ-bar curl'}),
                                        _jsx('p',{children:'Complete all prescribed hammer curl sets, then all reverse EZ-bar curl sets. Saved sets, exercise order and rest targets are retained. This is a serial sequence, not an alternating superset; no time savings are credited.'}),
                                        _jsx('p',{children:'The original archive stays unchanged. If the full serial session does not fit your saved time limit, the transfer is blocked rather than silently reducing your workout.'})
                                    ]}),
                                    c.conditionalOnActualRir!==undefined&&_jsx('div',{children:'Optional extension requires actual final RIR ≤ '+c.conditionalOnActualRir})
                                ]},i))})
                            ]}),
                            _jsx('ul',{children:s.weeks.map(w=>_jsx('li',{children:'Original week '+w.legacyWeek+' · '+formatReason(w.phase)+' · '+w.workingSets+' sets ('+w.sessions.map(d=>d.workingSets).join(' / ')+')'},w.legacyWeek))})
                        ]})
                    ]},sourceKey(s)))
                ]:_jsx('p',{role:'alert',children:formatReason(programming.reason)})}),
                calendarReady&&_jsxs('div',{'data-transfer-calendar-choices':true,children:[
                    _jsx('h3',{children:'Review next workouts'}),
                    _jsx('p',{children:'Choose a flexible or saved weekday schedule. Strict schedules require the first remaining week’s start date. Existing individual choices remain unchanged.'}),
                    calendarSources.some(s=>!calendars[sourceKey(s)]?.mode)&&_jsx(UiAction,{variant:'tonal',disabled:reviewLocked,onClick:()=>{
                        setCalendars(old=>{
                            const next={...old};
                            for(const s of calendarSources){const k=sourceKey(s);if(!next[k]?.mode)next[k]={mode:'flexible'};}
                            return next;
                        });
                        setContinuity(null);clearSettings();
                    },children:'Use flexible scheduling for remaining unreviewed plans'}),
                    ...calendarSources.map(s=>{
                        const c=calendars[sourceKey(s)]??{};
                        return _jsxs('fieldset',{children:[
                            _jsx('legend',{children:result.sources.find(x=>sourceKey(x)===sourceKey(s))?.name??s.id}),
                            select('Schedule mode',c.mode,[['flexible','Flexible — train in order on available days'],['strict','Strict — preserve saved weekdays']],v=>chooseCalendar(s,'mode',v)),
                            c.mode==='strict'&&_jsxs('label',{children:['First remaining week starts',_jsx(UiField,{type:'date',value:c.anchorDate??'',disabled:busy||settingsBusy,onChange:e=>chooseCalendar(s,'anchorDate',e.target.value)})]})
                        ]},sourceKey(s));
                    }),
                    _jsx(UiAction,{variant:'tonal',disabled:reviewLocked||!canReviewCalendar,onClick:reviewCalendar,children:'Review calendar continuity'}),
                    continuity&&_jsxs('div',{'data-transfer-continuity-review':true,children:continuity.status==='initial_transfer_continuity_review'?[
                        _jsx('strong',{children:'Next workout continuity verified'}),
                        ...continuity.sources.map(s=>_jsxs('div',{children:[
                            _jsx('h4',{children:result.sources.find(x=>x.kind===s.kind&&x.id===s.sourceId)?.name??s.sourceId}),
                            ['completed_cycle_archived','inactive_cycle_archived','inactive_program_archived'].includes(s.status)?_jsx('p',{children:'Archive only'}):
                                _jsx('p',{children:'Next original week '+s.next.weekIndex+' · '+(s.calendar.nextDate??'Flexible date')+' · '+s.calendar.mode+' · '+s.workingSets+' planned sets'+(s.newPlanId===continuity.selectedPlanId?' · Current plan':'')})
                        ]},s.kind+':'+s.sourceId)),
                        _jsx('p',{children:'Review only — your current training engine and saved workouts remain unchanged.'}),
                        isolated&&readSettings&&_jsx(UiAction,{variant:'tonal',disabled:reviewLocked,onClick:reviewSettings,children:settingsReview?'Review settings again':'Review saved settings'})
                    ]:_jsx('p',{role:'alert',children:formatReason(continuity.reason)+(continuity.detail?.reason?' — '+formatReason(continuity.detail.reason):'')})})
                ]}),
                isolated&&settingsReview&&(settingsReview.status==='initial_transfer_settings_review'&&continuityIntent&&reviewAssembly&&saveAssembly?
                    _jsxs(_Fragment,{children:[_jsx(InitialTransferSettingsPanel,{review:settingsReview,continuityIntent,reviewAssembly,saveAssembly,onSaved,onBusyChange:setSettingsBusy,automaticReview:!manualSettings},settingsReview.reviewFingerprint+':'+manualSettings),
                        _jsx(UiAction,{variant:'text',disabled:reviewLocked,onClick:()=>setManualSettings(x=>!x),children:manualSettings?'Use automatic equipment transfer':'Configure equipment manually instead'}),
                        _jsx(UiAction,{variant:'text',disabled:reviewLocked,onClick:()=>setShowTechnical(false),children:'Return to simple upgrade review'})]}):
                    _jsx('p',{role:'alert',children:formatReason(settingsReview.reason)}))
            ]}),
            _jsx('p',{children:'Your current engine stays active until you approve the final upgrade. Reviewing your training does not switch engines.'})
        ]:_jsx('p',{children:'Readiness review unavailable: '+String(result.reason??'Unknown reason')})}),
        result&&_jsx(UiAction,{variant:'text',disabled:reviewLocked,onClick:()=>{setResult(null);setChoices({});setProgramming(null);setPairDiagnostics([]);resetContinuity();},children:'Close readiness review'})
    ]});
}
export function BackupRestorePanel({ unit, initialFocus, onFocusHandled, onExport, onBackupSaved, onExportCSV, onExportBodyCSV, onImport, onPreviewImport, onOpenTransferReview }) {
    const [transfer, setTransfer] = useState(null);
    const [transferBusy, setTransferBusy] = useState(false);
    const transferBusyRef = useRef(false);
    const fileReadRef = useRef(0);
    const [readingFile, setReadingFile] = useState(false);
    useEffect(() => () => { fileReadRef.current += 1; }, []);
    const clearFileRead = () => { fileReadRef.current += 1; setReadingFile(false); };
    const closePanel = () => {
        clearFileRead(); setBackup(null); setImportMsg(null); setImportText("");
        setUndoSnap(null); setCsvUnit(null); setTransfer(null);
    };
    const [backup, setBackup] = useState(null); // "export" | "import" | null
    const [exportText, setExportText] = useState("");
    const [importText, setImportText] = useState("");
    const [importMsg, setImportMsg] = useState(null);
    const [csvUnit, setCsvUnit] = useState(null); // weight unit for a Strong export that does not state one
    const importPreview = useMemo(() => {
        if (!importText.trim())
            return null;
        try {
            if (importText.length > 20 * 1024 * 1024)
                throw new Error("Backup exceeds the 20 MB restore limit.");
            return onPreviewImport ? onPreviewImport(importText, { csvWeightUnit: csvUnit }) : { ok: false, msg: "Restore preview is unavailable. Reopen Settings and try again." };
        }
        catch (e) {
            return { ok: false, msg: e.message || "Backup is unreadable." };
        }
    }, [importText, onPreviewImport, csvUnit]);
    // The snapshot of the store as it was immediately before the last import, handed back by importData.
    // A merge can update records, apply synced deletions and hit storage limits. Undo needs the
    // complete pre-import snapshot; merging again cannot restore the previous state.
    const [undoSnap, setUndoSnap] = useState(null);
    const undoImport = () => {
        if (!undoSnap)
            return;
        const result = onImport(undoSnap, { replace: true });
        if (!result?.ok) {
            setImportMsg(result || { ok: false, msg: "Undo could not be completed." });
            return;
        }
        setUndoSnap(null);
        setImportMsg({ ok: true, msg: "Reverted to how things were before that restore." });
    };
    // Opening a preview or copying a partial CSV does not create a restorable backup.
    const openExport = () => { setExportText(onExport()); setBackup("export"); setTransfer(null); };
    // Deep link from Home's backup nudge: land with the export sheet already open and scrolled into
    // view, so "Back up" is one tap instead of navigate-then-hunt. Cleared after handling so the
    // sheet doesn't re-open every time Settings is revisited.
    const backupRef = useRef(null);
    useEffect(() => {
        if (initialFocus !== "export")
            return;
        openExport();
        const t = setTimeout(() => { try {
            backupRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        catch { } onFocusHandled?.(); }, 80);
        return () => clearTimeout(t);
    }, [initialFocus]);
    // A ref closes the same-tick double-tap window before React disables the buttons.
    const transferOnce = async (operation) => {
        if (transferBusyRef.current) return;
        transferBusyRef.current = true; setTransferBusy(true); setTransfer(null);
        try { await operation(); }
        finally { transferBusyRef.current = false; setTransferBusy(false); }
    };
    const copyExport = () => transferOnce(async () => {
        try {
            await navigator.clipboard.writeText(exportText);
            if (backup === "export") onBackupSaved?.();
            setTransfer({ ok: true, msg: backup === "csv" ? "CSV copied. Save it in your spreadsheet. Use Save backup for a full restore copy." : "Backup copied. Paste it into a file or another safe place." });
        } catch {
            setTransfer({ ok: false, msg: "Couldn't copy this text. Select and copy it manually, or download the backup file." });
        }
    });
    const fileInputRef = useRef(null);
    // Whether this device/browser can share a FILE (not just text) — gates showing the "Share to
    // cloud" button. Probed with the SAME mime type we actually share (text/plain — see shareBackupFile
    // for why), since canShare() answering "yes" for one mime doesn't mean it'll accept another.
    const [canShareFiles, setCanShareFiles] = useState(false);
    useEffect(() => {
        try {
            if (navigator.canShare && typeof File !== "undefined") {
                const probe = new File(["backup"], "probe.txt", { type: "text/plain" });
                setCanShareFiles(navigator.canShare({ files: [probe] }));
            }
        }
        catch { }
    }, []);
    // The backup is real JSON, but it's shared with a .txt name / text/plain mime rather than
    // application/json: several mobile OS share sheets (notably a number of Android Chrome / share
    // -target combinations) report canShare({files})=true for JSON and then have the actual share()
    // call silently reject or hand back zero compatible targets, which our catch below was previously
    // swallowing as "just download it" — invisible and confusing. text/plain is far more consistently
    // accepted by cloud-storage share targets, and it's byte-for-byte the same JSON content, so Restore
    // reads it back fine regardless of the .txt name. Plain "Download" still saves the conventional .json.
    const backupFileName = (forShare) => `pursuit-iron-backup-${new Date().toISOString().slice(0, 10)}.${forShare ? "txt" : "json"}`;
    // A download request is not proof that Android saved a file; tell the user to check Files.
    const downloadFile = (fallback = false) => {
        let url, anchor;
        try {
            url = URL.createObjectURL(new Blob([exportText], { type: "application/json" }));
            anchor = document.createElement("a");
            anchor.href = url; anchor.download = backupFileName(false);
            document.body.appendChild(anchor); anchor.click();
            onBackupSaved?.();
            setTransfer({ ok: true, msg: (fallback ? "Sharing unavailable. Download requested instead. " : "Download requested. ") + "Check Files or Downloads before leaving." });
        } catch {
            setTransfer({ ok: false, msg: "Couldn't download the backup. Try Copy text, or share the file if available." });
        } finally {
            anchor?.remove();
            if (url) setTimeout(() => URL.revokeObjectURL(url), 1500);
        }
    };
    const downloadBackupFile = () => transferOnce(() => downloadFile());
    const shareBackupFile = () => transferOnce(async () => {
        try {
            const file = new File([exportText], backupFileName(true), { type: "text/plain" });
            if (navigator.canShare?.({ files: [file] })) {
                await navigator.share({ files: [file], title: "Pursuit Iron backup" });
                onBackupSaved?.();
                setTransfer({ ok: true, msg: "Backup handed to your chosen app. Check that it saved the file." });
                return;
            }
        } catch (e) {
            if (e?.name === "AbortError") {
                setTransfer({ ok: true, msg: "Sharing cancelled. Your backup is ready to try again." });
                return;
            }
        }
        downloadFile(true);
    });
    const onPickFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        const requestId = ++fileReadRef.current;
        setImportText(""); setCsvUnit(null); setImportMsg(null); setReadingFile(false);
        if (file.size > 20 * 1024 * 1024) {
            setImportMsg({ ok: false, msg: "Backup exceeds the 20 MB restore limit." });
            return;
        }
        setReadingFile(true);
        try {
            const text = await file.text();
            if (requestId === fileReadRef.current) setImportText(text);
        } catch {
            if (requestId === fileReadRef.current) setImportMsg({ ok: false, msg: "Couldn't read that file. Choose it again or paste the backup text." });
        } finally {
            if (requestId === fileReadRef.current) setReadingFile(false);
        }
    };
    const doImport = () => {
        if (readingFile || !importPreview?.ok || importPreview.draftConflicts?.length)
            return;
        try {
            const r = onImport(importText, { csvWeightUnit: csvUnit });
            setImportMsg(r);
            if (r.ok) {
                setImportText("");
                setUndoSnap(r.undo || null);
            }
        }
        catch (e) {
            setImportMsg({ ok: false, msg: "Restore failed: " + (e.message || "unreadable backup") });
        }
    };
    return _jsxs('section', { className: 'wpb-backup', 'aria-busy': transferBusy || readingFile, 'aria-label': 'Backup and restore', children: [
        _jsx('div', { ref: backupRef, 'data-settings-anchor': 'backup', className: 'wpb-backup-heading', children:
            _jsx('h2', { className: 'wpb-settings-title', children: 'Backup & restore' }) }),
        _jsx('p', { className: 'wpb-backup-intro', children: 'Your training data stays on this device. Save a backup periodically so you can recover it or move it to another device.' }),
        backup === null && _jsxs(_Fragment, { children: [
            _jsxs('div', { className: 'wpb-backup-device-note', children: [
                _jsxs('div', { className: 'wpb-backup-device-title', children: [_jsx(Smartphone, { size: 15, 'aria-hidden': true }), 'Using two devices?'] }),
                _jsx('div', { children: 'Restores merge safely instead of replacing your log. Move the backup between devices whenever you want them to share the same history.' })
            ] }),
            _jsxs('div', { className: 'wpb-backup-actions', children: [
                _jsxs(UiAction, { onClick: openExport, variant: 'tonal', children: [_jsx(Save, { size: 15 }), ' Save backup'] }),
                _jsxs(UiAction, { onClick: () => { setBackup('import'); setImportMsg(null); setTransfer(null); }, variant: 'tonal', children: [_jsx(RefreshCw, { size: 15 }), ' Restore backup'] })
            ] }),
            onExportCSV && _jsxs(UiAction, { onClick: () => { setExportText(onExportCSV()); setBackup('csv'); setTransfer(null); }, variant: 'tonal',
                className: 'wpb-backup-wide-action', children: [_jsx(BarChart3, { size: 15 }), ' Export workout log (CSV)'] }),
            onExportBodyCSV && _jsxs(UiAction, { onClick: () => { setExportText(onExportBodyCSV()); setBackup('csv'); setTransfer(null); }, variant: 'tonal',
                className: 'wpb-backup-wide-action', children: [_jsx(Activity, { size: 15 }), ' Export body metrics (CSV)'] })
        ] }),
        (backup === 'export' || backup === 'csv') && _jsxs('div', { children: [
            _jsx('p', { className: 'wpb-backup-description', children: backup === 'csv'
                ? 'Copy this CSV into a spreadsheet (Excel, Google Sheets, Numbers).'
                : canShareFiles ? 'Send this file to your other device — Drive, Dropbox, email, anything. Review additions, updates and removals before restoring it there.'
                    : 'Copy this backup somewhere safe — or send it to your other device. Review additions, updates and removals before confirming a restore.' }),
            transfer && _jsx('div', { role: 'status', className: 'wpb-backup-status', 'data-ok': transfer.ok, children: transfer.msg }),
            _jsx(UiField, { as: "textarea", 'aria-label': 'Backup or CSV text to copy', readOnly: true, value: exportText, onFocus: e => e.target.select(), className: 'wpb-scroll mono wpb-backup-text' }),
            backup === 'export' && canShareFiles && _jsxs(UiAction, { onClick: shareBackupFile, disabled: transferBusy, variant: 'primary',
                className: 'wpb-backup-wide-action', children: [_jsx(Share2, { size: 16 }), ' Share backup'] }),
            _jsxs('div', { className: 'wpb-backup-actions wpb-backup-transfer-actions', children: [
                backup === 'export' && _jsx(UiAction, { onClick: downloadBackupFile, disabled: transferBusy, variant: canShareFiles ? 'tonal' : 'primary', children: canShareFiles ? 'Download file' : 'Download backup file' }),
                _jsx(UiAction, { onClick: copyExport, disabled: transferBusy, variant: backup === 'csv' ? 'primary' : 'tonal', children: 'Copy text' }),
                _jsx(UiAction, { onClick: closePanel, disabled: transferBusy, variant: 'tonal', children: 'Done' })
            ] }),
            _jsx('p', { className: 'wpb-backup-help', children: backup === 'csv' ? 'Tip: paste this into a spreadsheet.'
                : 'Includes saved programs, cycles, completed workout history, body log, settings, custom exercises, gyms and notes. Unfinished workouts and unsaved program drafts remain on this device; finish or save those before moving to another device.' })
        ] }),
        backup === 'import' && _jsxs('div', { children: [
            _jsxs(UiAction, { onClick: () => fileInputRef.current?.click(), variant: 'tonal', className: 'wpb-backup-pick-file',
                children: [_jsx(Upload, { size: 16 }), ' Choose backup or Strong/Hevy CSV…'] }),
            _jsx(UiField, { bare: true, 'aria-label': 'Choose a backup file or a Strong or Hevy CSV export', ref: fileInputRef, type: 'file',
                accept: 'application/json,.json,.txt,.csv,text/csv,text/comma-separated-values', hidden: true, onChange: onPickFile }),
            _jsx('p', { 'data-import-switch-hint': true, className: 'wpb-backup-switch-hint', children: 'Switching from Strong or Hevy? Export your workouts as CSV in that app and choose the file here. Review how it merges with your existing history before confirming.' }),
            _jsx('p', { className: 'wpb-backup-paste-hint', children: '— or paste the backup text —' }),
            _jsx(UiField, { as: "textarea", 'aria-label': 'Backup text to restore', value: importText,
                onChange: e => { clearFileRead(); setImportMsg(null); setImportText(e.target.value); }, placeholder: 'Paste backup text from your other device…', className: 'wpb-scroll mono wpb-backup-text' }),
            readingFile && _jsx('div', { role: 'status', className: 'wpb-backup-status', children: 'Reading file…' }),
            importPreview && _jsx(RestorePreview, { preview: importPreview, unit, csvUnit, onUnit: setCsvUnit }),
            importMsg && _jsx('div', { role: 'status', className: 'wpb-backup-import-status', 'data-ok': importMsg.ok, children: importMsg.msg }),
            undoSnap && _jsx(UiAction, { onClick: undoImport, variant: 'tonal', className: 'wpb-backup-wide-action', children: 'Undo this restore' }),
            _jsxs('div', { className: 'wpb-backup-actions wpb-backup-transfer-actions', children: [
                _jsx(UiAction, { onClick: doImport, disabled: readingFile || !importPreview?.ok || !!importPreview.draftConflicts?.length,
                    variant: 'primary', children: importPreview?.csv ? 'Import workouts' : 'Confirm restore' }),
                _jsx(UiAction, { onClick: closePanel, disabled: transferBusy, variant: 'tonal', children: 'Cancel' })
            ] }),
            _jsx('p', { className: 'wpb-backup-help', children: 'Check additions, updates and removals before confirming.' })
        ] })
    ] });
}
