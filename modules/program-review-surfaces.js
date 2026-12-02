// Program revision/restore/save presentation. Program state and persistence remain in App; training calculations remain in the canonical domain API.
import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';
import { useMemo } from 'react';
import { UiAction, UiCard, UiStatus, UiSheetClose, UiSheetHeading, UiSummary, UiChoice, UiAssistChip, UiChipRow, UiClickable, UiField } from './ui-primitives.js';
import { Pencil } from 'lucide-react';
import { fmtSets, programChangeLabels, PROG_STYLES, SPLITS } from './engine-api.js';
import { publicSplitName } from './next-engine/method-policy.js';
import { reviewProgramChanges, reviewContinuationChanges, optimizationRetentionOptions, programReviewKey, linkedLegacyOptimization, completedOptimizationSource, completedOptimizationCopyBlockReason, legacyOptimizationCopyBlockReason, reviewFreshCycleRestartSource } from './program-review.js';
import { programmingVersionFor } from './next-engine/program-refresh-review.js';
import { SessionChoiceDialog } from './session-choice-dialog.js';
import { useProgramSheetFocus } from './program-sheet-focus.js';

export function ProgramChangeDetails({ changes, emptyText, loadReferences = [] }) {
    return _jsxs('div', { className: 'wpb-program-change-details', children: [
            changes.config.map((change, index) => _jsxs("div", { className: "wpb-program-review-setting", children: [
                _jsx("strong", { children: change.label }), _jsx("span", { children: `${change.before} → ${change.after}` })] }, index)),
            changes.days.map(day => _jsxs("section", { className: "wpb-program-review-day", children: [
                _jsx("h3", { children: day.label }),
                day.beforeMinutes !== day.afterMinutes && _jsx("p", { children: day.beforeMinutes > 0 && day.afterMinutes > 0 ? `Week 1 estimate: ${day.beforeMinutes} → ${day.afterMinutes} min` : day.afterMinutes > 0 ? `New session · ${day.afterMinutes} min estimated` : "Session removed" }),
                day.rows.map((row, index) => _jsxs("article", { className: "wpb-program-review-row", children: [
                    _jsx("strong", { children: row.name }), _jsx("small", { children: row.kind }),
                    _jsx("div", { className: "wpb-program-review-columns", children: [['Before', row.before], ['After', row.after]].map(([label, lines]) =>
                        _jsxs("div", { children: [_jsx("h4", { children: label }), ...lines.map((line, i) => _jsx("p", { children: line }, i))] }, label)) })] }, `${row.id}:${index}`))] }, day.id)),
            !changes.count && _jsx('p', { children: emptyText }),
            loadReferences.length>0&&_jsxs("details",{className:"wpb-save-review-details",children:[
                _jsx(UiSummary,{children:"Previous physical loads · "+loadReferences.length+" matched day/exercise references"}),
                _jsx("p",{className:"wpb-type-support-muted",children:"These are actual historical working sets, not new targets. Verify your gym, machine and starting load before training the copy."}),
                ...loadReferences.map(row=>_jsxs("p",{className:"wpb-type-support-muted",children:[
                    row.dayLabel+" · "+row.name+": ",row.sets.map(set=>set.weight+" "+row.unit+" × "+set.reps).join(", ")]},row.dayId+':'+row.legacyId))
            ]})] });
}

// The remaining refresh uses exact week projections instead of showing a
// regenerated Week 1 as if it had replaced completed training.
export function RemainingRefreshDetails({refresh}) {
    const value = ex => ex ? `${ex.sets} × ${ex.reps.join('–')} · ${ex.rir.join('–')} RIR · ${ex.restSeconds}s rest${ex.technique ? ' · ' + ex.technique : ''}${ex.progressionStyle ? ' · ' + (PROG_STYLES[ex.progressionStyle] || ex.progressionStyle) : ''}` : 'Not scheduled';
    return _jsxs("div",{className:"wpb-program-change-details",children:[
        _jsx("p",{className:"wpb-program-review-status",children:refresh.mode==='manual_week'?`Week ${refresh.edit.week} only · other workouts protected`:`Weeks ${refresh.firstWeek}–${refresh.weeks.at(-1)?.before.week} · manual prescriptions protected`}),
        refresh.historyContext&&_jsx("p",{className:"wpb-type-support-muted",children:refresh.historyContext.workoutCount===0?"No comparable completed workouts yet; this is a programming-only comparison.":refresh.historyContext.needsRecoveryReview?`${refresh.historyContext.workoutCount} measured workouts · recovery review recommended before optimization.`:`${refresh.historyContext.workoutCount} measured workouts · recovery assessment: ${refresh.historyContext.recoveryStatus.replaceAll("_"," ")}.`}),
        refresh.preservedDeloadWeek!=null&&_jsx("p",{className:"wpb-type-support-muted",children:`Week ${refresh.preservedDeloadWeek} is your existing deload and stays unchanged.`}),
        ...refresh.weeks.map(week=>_jsxs("details",{className:"wpb-save-review-details",open:refresh.mode==='manual_week'||week.before.week===refresh.firstWeek,children:[
            _jsx(UiSummary,{children:`Week ${week.before.week} · ${week.before.sets} → ${week.after.sets} sets · ${week.changes.length} exercise changes`}),
            ...week.after.sessions.map(day=>{
                const prior=week.before.sessions.find(d=>d.day===day.day);
                return _jsx("p",{className:"wpb-type-support-muted",children:`${day.label}: ${prior ? Math.round(prior.estimatedMinutes)+" → " : ""}${Math.round(day.estimatedMinutes)} min`},day.day);
            }),
            ...(week.regionChanges??[]).map(row=>_jsx("p",{className:"wpb-type-support-muted",children:`${row.region.replaceAll('_',' ')}: ${fmtSets(row.before)} → ${fmtSets(row.after)} regional sets`},'region-'+row.region)),
            ...(week.frequencyChanges??[]).map(row=>_jsx("p",{className:"wpb-type-support-muted",children:`${row.name}: ${row.before} → ${row.after} training days per week`},'frequency-'+row.exerciseId)),
            ...week.changes.map((change,i)=>_jsxs("article",{className:"wpb-program-review-row",children:[
                _jsx("strong",{children:(change.after??change.before).name}),
                change.changedFields?.includes('slot')&&_jsx("p",{className:"wpb-type-support-muted",children:`Exercise order: ${change.before.slot+1} → ${change.after.slot+1}`}),
                change.changedFields?.includes('linked')&&_jsx("p",{className:"wpb-type-support-muted",
                    children:change.after.linked?"Superset with the next exercise":"Superset link removed"}),
                _jsx("small",{children:`${change.kind==='added'?'Added':change.kind==='removed'?'Removed':'Updated'} · ${[...week.after.sessions,...week.before.sessions].find(d=>d.exercises.some(e=>e.key===(change.after??change.before).key))?.label??'Training day'}`}),
                _jsx("div",{className:"wpb-program-review-columns",children:[
                    _jsxs("div",{children:[_jsx("h4",{children:"Before"}),_jsx("p",{children:value(change.before)})]}),
                    _jsxs("div",{children:[_jsx("h4",{children:"After"}),_jsx("p",{children:value(change.after)})]})]})
            ]},i)),
            !week.changes.length&&_jsx("p",{children:"No exercise or prescription changes."})
        ]},week.before.week))
    ]});
}

export function ProgramRevisionReview({ review, onApply, onClose }) {
    const changes = useMemo(() => review.remainingRefresh || review.deloadRemoval ? null : reviewProgramChanges(review.before, review.after), [review]);
    if(review.deloadRemoval){
        const {recoveryWeek,beforeWeeks,afterWeeks,successor}=review.deloadRemoval;
        const date=value=>new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
        return _jsx(SessionChoiceDialog,{title:review.title,onClose,dismissible:!review.saving,className:'wpb-program-revision',
            footer:_jsxs('div',{className:'wpb-program-revision-footer',children:[
                _jsx(UiAction,{disabled:!!review.saving,onClick:onClose,children:'Keep deload'}),
                _jsx(UiAction,{variant:'primary',disabled:!!review.saving,onClick:onApply,children:review.saving?'Removing…':'Remove deload'})
            ]}),
            children:_jsxs('div',{'data-program-review':true,children:[
                _jsx('p',{children:`Remove the scheduled recovery in week ${recoveryWeek}. This block goes from ${beforeWeeks} to ${afterWeeks} weeks.`}),
                successor&&_jsx('p',{children:successor.beforeDate===null?
                    `${review.successorName} starts in cycle week ${successor.afterWeek}, one week earlier.`:
                    `${review.successorName} would start ${date(successor.afterDate)}, one week earlier than ${date(successor.beforeDate)}.`}),
                _jsx('p',{children:'Working weeks and completed workouts stay the same. Restore the deload from Earlier layouts before logging another workout.'}),
                review.saveError&&_jsx('p',{role:'alert',children:review.saveError})
            ]})
        });
    }
    if (review.remainingRefresh) return _jsx(SessionChoiceDialog,{title:review.title,onClose,dismissible:!review.saving,className:"wpb-program-revision",footer:_jsxs("div",{className:"wpb-program-revision-footer",children:[_jsx(UiAction,{disabled:!!review.saving,onClick:onClose,children:"Keep current plan"}),!review.readOnly&&_jsx(UiAction,{variant:"primary",disabled:!!review.saving,onClick:onApply,"data-apply-program-review":true,children:review.saving?"Saving…":review.remainingRefresh.mode==='manual_week'?"Apply week targets":"Apply remaining changes"})]}),children:_jsxs("div",{"data-program-review":true,children:[_jsx("p",{className:"wpb-program-review-status",children:"Preview · nothing has changed"}),_jsx("p",{children:review.message}),review.saveError&&_jsx("p",{role:"alert",className:"wpb-program-review-status",children:review.saveError}),review.readOnly&&_jsx("p",{role:"status",className:"wpb-program-review-status",children:review.readOnlyReason}),_jsx(RemainingRefreshDetails,{refresh:review.remainingRefresh})]})});
    return _jsx(SessionChoiceDialog, { title: review.title, onClose, className: "wpb-program-revision", footer:
        _jsxs("div", { className: "wpb-program-revision-footer", children: [
            _jsx(UiAction, { variant: "text", type: "button", onClick: onClose, className: "wpb-session-choice", children: "Keep current plan" }),
            _jsx(UiClickable, { type: "button", onClick: onApply, "data-apply-program-review": true, className: "wpb-session-choice", children: "Apply changes" })] }),
        children: _jsxs("div", { "data-program-review": true, children: [
            _jsx("p", { className: "wpb-program-review-status", children: "Preview · nothing changes until you apply." }),
            _jsxs("section", { className: "wpb-program-review-scope", "aria-label": "Change impact", children: [
                _jsxs("p", { children: [_jsx("strong", { children: "What changes" }),
                    _jsx("span", { children: changes.count ? `${changes.count} setting or exercise difference${changes.count === 1 ? '' : 's'}` : "No visible setting or exercise differences" })] }),
                _jsxs("p", { children: [_jsx("strong", { children: "Why" }), _jsx("span", { children: review.message })] }),
                _jsxs("p", { children: [_jsx("strong", { children: "When" }), _jsx("span", { children: "After you choose Apply changes" })] }),
                _jsxs("p", { children: [_jsx("strong", { children: "What stays intact" }), _jsx("span", { children: "Completed workouts; a restorable copy of the previous layout is kept" })] })
            ] }),
            review.audit && _jsxs("section", { className: "wpb-program-review-audit", children: [
                _jsx("h3", { children: "Volume check" }),
                _jsx("p", { children: `${review.audit.before.length} findings before · ${review.audit.after.length} remaining after` }),
                review.audit.after.map((issue, index) => _jsx("p", { children: `${issue.label}: ${fmtSets(issue.v)} sets · ${issue.fix || (issue.status === 'under' ? 'still below the planned minimum' : 'still above the planned maximum')}` }, `${issue.region}:${index}`))] }),
            _jsx(ProgramChangeDetails, { changes, emptyText: "The exercise list, weekly targets and displayed settings match. Applying keeps the rebuilt program details." })] }) });
}
export function ProgramLayoutHistory({ program, onRestore }) {
    if (!program.layoutHistory?.length) return null;
    return _jsxs("section", { className: "wpb-program-layout-history", "aria-label": "Earlier layouts", children: [
        _jsx("h3", { children: "Earlier layouts" }),
        _jsx("p", { children: "Saved exercises, settings and targets. Review before restoring." }),
        program.layoutHistory.map((revision, index) => _jsxs(UiClickable, { type: "button", className: "wpb-session-choice",
            "data-restore-program-layout": index, onClick: () => onRestore(revision), children: [
                _jsx("strong", { children: revision.label }),
                _jsx("span", { children: new Date(revision.at).toLocaleString() }), _jsx("span", { children: "Review restore" })] }, `${revision.at}:${index}`))] });
}

export function ProgramSaveReview({ program, changes, scope, onScope, conflicts, onConfirm, onClose }) {
    const detailedChanges = useMemo(() => changes.map(change => ({ ...change,
        details: reviewProgramChanges(change.before, change.after) })), [changes]);
    // One focus owner for Program dialogs: closed <details> and disabled actions
    // are excluded from the keyboard cycle; Escape cannot reach the background.
    const { attachPanel, onPanelKeyDown } = useProgramSheetFocus(onClose);
    return _jsx("div", { className: "wpb-backdrop wpb-save-review-backdrop", role: "dialog", "aria-modal": "true",
        "aria-labelledby": "program-save-title", onClick: event => { if (event.target === event.currentTarget) onClose(); },
        children: _jsxs("div", { ref: attachPanel, tabIndex: -1, onKeyDown: onPanelKeyDown,
            onClick: e => e.stopPropagation(), className: "wpb-save-review-panel", children: [_jsxs(UiSheetHeading, { className: "wpb-ui-sheet-heading wpb-save-review-heading", children: [_jsx("h2", { id: "program-save-title", className: "wpb-ui-sheet-title wpb-save-review-title", children: "Review changes" }), _jsx(UiSheetClose, { chrome: "dialog", "aria-label": "Close change review",
                        onClick: onClose, className: "wpb-save-review-close" })] }), _jsxs("div", { className: "wpb-scroll wpb-save-review-scroll wpb-ui-sheet-scroll", children: [_jsx("p", { className: "wpb-save-review-intro", children: "Review the saved programs affected. Completed workout history stays as logged." }), program.cycleId && _jsxs("fieldset", { className: "wpb-save-review-scope", children: [_jsx("legend", { className: "wpb-save-review-legend", children: "Apply exercise changes to" }), [["program", "This block only"], ["cycle", "Linked cycle blocks"]].map(([value, label]) => _jsxs("label", { className: "wpb-save-review-option", children: [_jsx(UiField, { bare: true, type: "radio", name: "program-save-scope", value: value, checked: scope === value, onChange: () => onScope(value) }), label] }, value)), _jsx("div", { className: "wpb-save-review-help", children: "Linked blocks use the cycle's exercise-sharing rules. Only blocks listed below will change; each keeps its own training targets." })] }), _jsxs("div", { className: "wpb-save-review-count", children: [changes.length, " saved ", changes.length === 1 ? "program" : "programs", " will change"] }), detailedChanges.map(({ before, after, details }) => _jsxs("div", { className: "wpb-save-review-change", children: [_jsx("strong", { className: "wpb-save-review-name", children: after.name }), _jsx("div", { className: "wpb-save-review-summary", children: programChangeLabels(before, after).join(" · ") }),
            _jsxs('details', { className: 'wpb-save-review-details', children: [
                _jsx(UiSummary, { children: 'View before and after' }),
                _jsx(ProgramChangeDetails, { changes: details, emptyText: 'The displayed exercise targets match; the saved details listed above will change.' })
            ] })] }, after.id)), !!conflicts.length && _jsxs("div", { role: "alert", className: "wpb-save-review-alert", children: ["Another affected block has draft changes: ", conflicts.map(x => x.after.name).join(", "), ". Save or discard that draft first, or choose This block only."] }), _jsx("div", { className: "wpb-save-review-undo", children: "You can undo this save from the program screen until the next save or app reload. Later edits can prevent undo." })] }), _jsxs("div", { className: "wpb-save-review-footer", children: [_jsx(UiAction, { variant: "primary", disabled: !changes.length || !!conflicts.length, onClick: onConfirm, className: "wpb-save-review-confirm", children: "Save reviewed changes" }), _jsx(UiAction, { variant: "tonal", onClick: onClose, className: "wpb-save-review-cancel", children: "Keep editing" })] })] }) });
}

// Optimization review is presentation only; App retains the atomic state and write authorities.
// Keep the actual refusal available for troubleshooting, but do not show
// internal arbiter identifiers as the primary mobile explanation.
function optimizationReasonSummary(reason){
    if(/remaining week \d+ still needs a programming adjustment|remaining locked workout layout/i.test(reason))
        return 'Some remaining exercises or targets still conflict with the training audit. Nothing has changed.';
    if(/saved training preferences, schedule, or gym restrictions/i.test(reason))
        return 'The proposed layout conflicts with your saved schedule or training settings. Nothing has changed.';
    if(/saved training settings are incomplete/i.test(reason))
        return 'Some older training settings could not be verified. Your original program is unchanged.';
    return reason;
}
function OptimizationReason({reason}){
    const summary=optimizationReasonSummary(reason);
    return _jsxs("div",{children:[
        _jsx("p",{className:"wpb-type-support-muted",children:summary}),
        summary!==reason&&_jsxs("details",{children:[
            _jsx(UiSummary,{children:"Technical details"}),
            _jsx("p",{className:"wpb-type-support-muted",children:reason})
        ]})
    ]});
}
// Surface the first affected week's computed outcomes before technical details.
function OptimizationOutcome({refresh}){
    const week=refresh.weeks?.[0];
    if(!week)return null;
    const sessions=week.after.sessions.flatMap(day=>{
        const prior=week.before.sessions.find(d=>d.day===day.day);
        if(!prior||!Number.isFinite(prior.estimatedMinutes)||!Number.isFinite(day.estimatedMinutes))return [];
        const before=Math.round(prior.estimatedMinutes),after=Math.round(day.estimatedMinutes);
        return before===after?[]:[{label:day.label,day:day.day,before,after}];
    });
    return _jsxs("div",{className:"wpb-ui-stack","data-testid":"optimization-outcome",children:[
        _jsx("strong",{children:`Week ${week.before.week} · first affected week`}),
        _jsx("p",{className:"wpb-type-support-muted",children:"Planned changes, not measured performance gains."}),
        _jsx("p",{children:`${week.before.sets} → ${week.after.sets} planned sets · ${week.changes.length} exercise or prescription changes`}),
        (()=>{const total=(refresh.weeks??[]).reduce((n,w)=>n+(w.changes?.length??0),0),weeks=(refresh.weeks??[]).length;
            return weeks>1||total===0?_jsx("p",{className:"wpb-type-support-muted",children:total===0?"Programming version update only · no workout changes across the remaining weeks":`${total} changes across ${weeks} remaining weeks`}):null;})(),
        sessions.length>0&&_jsx("p",{className:"wpb-type-support-muted",children:`${sessions.length} sessions with changed duration estimates`}),
        (sessions.length||week.regionChanges?.length||week.frequencyChanges?.length)?_jsxs("details",{children:[
            _jsx(UiSummary,{children:"Duration, muscle volume and lift frequency"}),
            ...sessions.map(day=>_jsx("p",{className:"wpb-type-support-muted",children:`${day.label}: ${day.before} → ${day.after} min estimated`},day.day)),
            ...(week.regionChanges??[]).map(row=>_jsx("p",{className:"wpb-type-support-muted",children:`${row.region.replaceAll('_',' ')}: ${fmtSets(row.before)} → ${fmtSets(row.after)} regional sets`},'region-'+row.region)),
            ...(week.frequencyChanges??[]).map(row=>_jsx("p",{className:"wpb-type-support-muted",children:`${row.name}: ${row.before} → ${row.after} training days per week`},'frequency-'+row.exerciseId))
        ]}):null
    ]});
}
// An active block is not a copy. Summarize the actual remaining workouts
// before exposing exact prescription and metadata detail.
function ContinuationOutcome({review}){
    const summary=useMemo(()=>reviewContinuationChanges(review),[review]);
    if(!summary)return _jsxs("details",{children:[
        _jsx(UiSummary,{children:"Review saved program changes"}),
        _jsx(ProgramChangeDetails,{changes:review.changes,loadReferences:review.loadReferences,emptyText:"No displayed changes."})
    ]});
    const visits=summary.weeks.reduce((n,w)=>n+w.days.length,0);
    const duration=review.changes.config.find(c=>c.label==="Cycle working weeks");
    return _jsxs("div",{className:"wpb-ui-stack","data-testid":"continuation-outcome",children:[
        _jsx("strong",{children:"Update this block · keep your progress"}),
        _jsx("p",{children:`Weeks ${summary.firstWeek}–${summary.lastWeek} · ${visits} remaining workout${visits===1?'':'s'} with changes`}),
        _jsx("p",{className:"wpb-type-support-muted",children:"Completed workouts and manually owned targets stay unchanged. No workout history is rewritten."}),
        summary.protectedDayCount>0&&_jsx("p",{className:"wpb-type-support-muted",children:`${summary.protectedDayCount} completed workout${summary.protectedDayCount===1?'':'s'} this week stay unchanged.`}),
        summary.historicalOccurrences>0&&_jsx("p",{className:"wpb-type-support-muted",children:`${summary.historicalOccurrences} completed workouts retained as historical evidence. These are not new weight targets.`}),
        ...summary.retainedFinishers.map(item=>_jsx("p",{className:"wpb-type-support-muted",children:`${item.day}: Hammer Curl + Reverse EZ-Bar Curl finisher kept · ${item.weeks.length===1?'week '+item.weeks[0]:'weeks '+item.weeks.join(', ')}`},item.day)),
        duration&&_jsx("p",{children:`Cycle record corrected: ${duration.before} → ${duration.after} working weeks (matches your saved block).`}),
        ...summary.weeks.map(w=>_jsxs("details",{className:"wpb-save-review-details",children:[
            _jsx(UiSummary,{children:`Week ${w.week} · ${w.days.length} workout${w.days.length===1?'':'s'} updated`}),
            ...w.days.map(day=>_jsxs("section",{className:"wpb-program-review-day",children:[
                _jsx("h3",{children:day.label}),
                ...day.rows.map(row=>_jsxs("article",{className:"wpb-program-review-row",children:[
                    _jsx("strong",{children:row.name}),_jsx("small",{children:row.kind}),
                    row.kind==="Order changed"?_jsx("p",{children:`Position ${row.before.slot+1} → ${row.after.slot+1} · targets unchanged`}):
                    _jsxs("div",{className:"wpb-program-review-columns",children:[
                        _jsxs("div",{children:[_jsx("h4",{children:"Current"}),_jsx("p",{children:row.before?.target??"Not scheduled"})]}),
                        _jsxs("div",{children:[_jsx("h4",{children:"Updated"}),_jsx("p",{children:row.after?.target??"Not scheduled"})]})
                    ]})
                ]},row.key))
            ]},day.id))
        ]},w.week)),
        review.changes.config.length>0&&_jsxs("details",{className:"wpb-save-review-details",children:[
            _jsx(UiSummary,{children:"Settings and technical details"}),
            _jsx(ProgramChangeDetails,{changes:{config:review.changes.config,days:[],count:review.changes.config.length},loadReferences:review.loadReferences})
        ]})
    ]});
}

// Derive presentation-only choices from already guarded candidates. A cycle
// selection is indivisible; this never bypasses the preview or apply guards.
export function buildOptimizationSelectionUnits(items,groups,cycles){
    const groupIds=new Set(groups.flatMap(g=>g.required));
    const eligibleIds=new Set(items.filter(item=>!item.reason).map(item=>item.id));
    return [
        ...groups.filter(g=>g.required.length&&g.required.every(id=>eligibleIds.has(id))).map(g=>({key:'cycle:'+g.id,label:cycles.find(c=>c.id===g.id)?.name||'Training cycle',ids:g.required,cycle:true})),
        ...items.filter(item=>eligibleIds.has(item.id)&&!groupIds.has(item.id)).map(item=>({key:'program:'+item.id,label:item.name,ids:[item.id]}))
    ];
}
export function toggleOptimizationScopeSelection(scope,key){
    if(!scope||scope.phase!=='choose'||!scope.selectionUnits?.some(unit=>unit.key===key))return scope;
    const selected=new Set(scope.selectedUnitIds);
    if(selected.has(key))selected.delete(key);else selected.add(key);
    return {...scope,selectedUnitIds:[...selected]};
}
export function ProgrammingOptimizationReview({scope,onClose,onPreview,onApply,onSelection,onRetention,onEditRetention}) {
    const ready=scope.items.filter(i=>i.review&&!i.reason);
    const current=scope.items.filter(i=>i.review?.noChange&&!i.groupBlocked);
    const attention=scope.items.filter(i=>i.reason&&(i.groupBlocked||!i.review?.noChange));
    const excluded=scope.items.filter(i=>i.excluded);
    const selectionEmpty=!!scope.selectionUnits&&!scope.selectedUnitIds.length;
    const restartBlocked=!!(scope.freshCycleId&&scope.phase==="choose"&&scope.error&&scope.items.every(i=>i.reason===scope.error));
    const groups=restartBlocked?[scope.error]:[...new Set(scope.items.filter(i=>i.groupBlocked).map(i=>i.reason))];
    const selectedPlans=scope.selectionUnits?new Set(scope.selectionUnits.filter(u=>scope.selectedUnitIds.includes(u.key)).flatMap(u=>u.ids)):null;
    const retentionItems=scope.items.filter(i=>i.retentionOptions?.length&&(!selectedPlans||selectedPlans.has(i.id))&&!i.excluded);
    const retentionCount=retentionItems.filter(item=>!item.reason).reduce((sum,item)=>sum+item.retainedExerciseKeys.length,0);
    return _jsx(SessionChoiceDialog,{
        title:scope.freshCycleId?"Optimized cycle from Week 1":scope.freshRestart?"Optimized copy from Week 1":"Optimize programming",
        dismissible:!scope.saving&&scope.phase!=="preparing",
        onClose:()=>{if(!scope.saving&&scope.phase!=="preparing")onClose();},
        className:"wpb-program-revision wpb-plan-changes-dialog",
        footer:_jsxs("div",{className:"wpb-program-revision-footer",children:[
            scope.phase==="choose"&&_jsx(UiAction,{variant:"primary",disabled:selectionEmpty||!scope.items.some(i=>!i.reason),onClick:onPreview,children:scope.freshCycleId?"Review fresh cycle":scope.freshRestart?"Review fresh copy":"Review available upgrades"}),
            scope.phase==="preparing"&&_jsx("p",{role:"status",children:"Preparing reviewed upgrades…"}),
            scope.phase==="review"&&_jsx(UiAction,{variant:"primary",disabled:scope.saving||!ready.length||(scope.freshCycleId&&ready.length!==scope.items.length),onClick:onApply,children:scope.saving?"Saving…":scope.freshCycleId?"Save optimized cycle":scope.freshRestart?"Save optimized copy":"Apply reviewed upgrades"}),
            _jsx(UiAction,{disabled:scope.saving||scope.phase==="preparing",onClick:()=>onClose(),children:"Keep current programming"})
        ]}),
        children:_jsxs("div",{className:"wpb-ui-stack wpb-plan-changes-body wpb-scroll",children:[
            _jsx("p",{className:"wpb-type-body-muted",children:scope.phase==="review"
                ?(ready.length?(scope.freshCycleId?"All phases reviewed. Save the entire copy together, or keep your current programming.":"Review complete. Apply only the available changes."):current.length>0&&current.length+excluded.length===scope.items.length
                    ?"Your reviewed programs are up to date. Nothing needs to change."
                    :"No upgrades can be applied yet. Your current programming is unchanged.")
                :scope.freshRestart?"Review a new Week 1 copy before saving. Your existing training stays unchanged.":"Review changes to exercises, sets, reps and recovery before applying. Your completed workouts and manual targets stay protected."}),
            scope.phase==="choose"&&_jsxs("div",{className:"wpb-ui-stack",children:[
                _jsx("h3",{children:"Review scope"}),
                _jsx("p",{children:scope.freshCycleId?`${scope.cycleName} · ${scope.items.length} phases`:scope.items.length===1?"One saved program":`${scope.items.length} saved programs`}),
                !!scope.groups?.length&&_jsx("p",{className:"wpb-type-support-muted",children:`${scope.groups.length} linked ${scope.groups.length===1?"cycle":"cycles"}: current and upcoming blocks are reviewed and applied together or left unchanged.`}),
                _jsx("p",{className:"wpb-type-support-muted",children:scope.freshCycleId?"Create a separate, unstarted cycle from Week 1 of its first phase. All phases are reviewed together. Your original cycle, workouts, and active training stay unchanged. Starting loads are reviewed references, not earned progression.":scope.freshRestart?"Create an independent, unstarted program optimized from Week 1. The original program, cycle, completed workouts and active training remain unchanged. A linked block becomes a standalone copy, not a duplicate of the entire cycle.":"An active program is optimized only from its next uncompleted workout. Completed weeks keep their original prescriptions. To train from Week 1, review a separate optimized copy from the saved program page. Unavailable programs are excluded."}),
                scope.selectionUnits?.length>0&&_jsxs("fieldset",{className:"wpb-ui-stack",children:[
                    _jsx("legend",{children:"Choose plans to review"}),
                    _jsx("p",{className:"wpb-type-support-muted",children:"All eligible plans are selected initially. Each active cycle is one choice."}),
                    ...scope.selectionUnits.map(unit=>_jsx(UiChoice,{kind:"filter",selected:scope.selectedUnitIds.includes(unit.key),"aria-label":`Include ${unit.label}${unit.cycle?" (entire cycle)":""}`,onClick:()=>onSelection(unit.key),children:unit.cycle?`${unit.label} · ${unit.ids.length} blocks`:unit.label},unit.key))
                ]})
            ]}),
            scope.phase==="choose"&&retentionItems.some(i=>!i.reason)&&_jsx(UiStatus,{role:"status",children:retentionCount?`${retentionCount} exercise ${retentionCount===1?"choice":"choices"} selected to keep`:"Optional · choose exercises you want to keep"}),
            scope.phase==="choose"&&retentionItems.filter(i=>!i.reason).map(item=>_jsxs("details",{className:"wpb-save-review-details",children:[
                _jsx(UiSummary,{children:`Keep exercises · ${item.name} · ${item.retainedExerciseKeys.length} selected`}),
                _jsx("p",{className:"wpb-type-support-muted",children:scope.freshCycleId?"Optional: keep exercises in this phase of the fresh cycle. Every phase must pass review, or no copy is saved.":scope.freshRestart?"Optional: keep selected exercises in the fresh program. Sets and reps may still improve. If your choices cannot pass the training audit, the copy will not be saved.":"Optional: keep selected exercises in this block's remaining workouts. Sets and reps may still improve. If your choices cannot pass the training audit, no upgrade will be applied."}),
                ...item.retentionOptions.map(day=>_jsxs("details",{className:"wpb-save-review-details",children:[
                    _jsx(UiSummary,{"data-retention-day":day.id,children:`${day.label} · ${day.exercises.filter(ex=>item.retainedExerciseKeys.includes(ex.key)).length}/${day.exercises.length} kept`}),
                    _jsx("div",{className:"wpb-ui-stack",children:day.exercises.map(ex=>_jsx(UiChoice,{kind:"filter",selected:item.retainedExerciseKeys.includes(ex.key),"aria-label":`Keep ${ex.name} on ${day.label}`,onClick:()=>onRetention(item.id,ex.key),children:ex.name},ex.key))})
                ]},day.id))
            ]},item.id)),
            scope.phase==="review"&&retentionItems.length>0&&_jsx(UiChipRow,{children:_jsx(UiAssistChip,{icon:Pencil,disabled:scope.saving,onClick:onEditRetention,children:"Change exercises to keep"})}),
            scope.phase==="review"?_jsxs(UiStatus,{role:"status",className:"wpb-optimize-tally","aria-label":`${ready.length} ready · ${current.length} up to date · ${attention.length} need attention${excluded.length?` · ${excluded.length} not selected`:""}`,children:[
                _jsx("span",{"data-active":ready.length>0,children:`${ready.length} ready`}),
                _jsx("span",{children:`${current.length} up to date`}),
                _jsx("span",{children:`${attention.length} need attention`}),
                excluded.length>0&&_jsx("span",{children:`${excluded.length} not selected`})
            ]}):_jsx(UiStatus,{role:"status",children:scope.phase==="review"
                ?""
                :scope.freshCycleId?`${scope.items.length} phases to review together`:`${scope.items.length} saved ${scope.items.length===1?"program":"programs"} to review`}),
            ...groups.map(reason=>_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card",children:[
                _jsx("strong",{children:"Cycle needs attention"}),
                _jsx("p",{className:"wpb-type-support-muted",children:restartBlocked?"All phases must pass review before a fresh copy can be saved. Your existing training is unchanged.":"Current and future blocks are reviewed together. No part of this blocked cycle will be changed."}),
                restartBlocked?_jsx("p",{role:"alert",children:reason}):_jsx(OptimizationReason,{reason})
            ]},reason)),
            ...scope.items.filter(item=>scope.phase!=="choose"||!scope.selectionUnits||item.reason).map(item=>_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card",children:[
                _jsx("strong",{children:item.name}),
                _jsx("p",{role:"status",className:"wpb-optimize-state","data-state":item.excluded?"idle":item.reason&&!item.review?.noChange||item.groupBlocked?"attention":item.review&&!item.review.noChange?"ready":"idle",children:item.excluded?"Not selected":item.groupBlocked?(item.review?.noChange?"Up to date · cycle blocked":"Cycle blocked"):item.review?.finishedActive?"Finished · kept as trained":item.review?.noChange?"Up to date":item.reason?"Needs attention":item.review?(scope.freshCycleId?"Ready to copy":"Ready to apply"):scope.phase==="preparing"?"Checking programming…":"Available for review"}),
                item.reason&&!item.groupBlocked&&!item.review?.noChange&&!restartBlocked&&_jsx(OptimizationReason,{reason:item.reason}),
                item.review&&!item.review.noChange&&!item.groupBlocked&&!scope.freshCycleId&&_jsxs("details",{className:"wpb-save-review-details",children:[_jsx(UiSummary,{children:item.review.copyReview&&!item.review.copyReview.inPlace?"Saves a separate copy":"Updates remaining training"}),_jsx("p",{className:"wpb-type-support-muted",children:item.review.message})]}),
                item.review?.remainingRefresh&&!item.review.noChange&&!item.groupBlocked&&_jsx(OptimizationOutcome,{refresh:item.review.remainingRefresh}),
                item.review?.remainingRefresh&&!item.review.noChange&&!item.groupBlocked&&_jsxs("details",{children:[
                    _jsx(UiSummary,{children:"View exact week and exercise changes"}),
                    _jsx(RemainingRefreshDetails,{refresh:item.review.remainingRefresh})
                ]}),
                (item.review?.copyReview?.retainedExerciseKeys?.length>0||item.review?.remainingRefresh?.retainedExerciseKeys?.length>0)&&!item.groupBlocked&&!item.reason&&_jsx("p",{className:"wpb-type-support-muted",children:"Kept by your choice: "+item.retentionOptions.flatMap(day=>day.exercises.filter(ex=>(item.review.copyReview?.retainedExerciseKeys??item.review.remainingRefresh?.retainedExerciseKeys??[]).includes(ex.key)).map(ex=>day.label+" · "+ex.name)).join("; ")}),
                item.review?.copyReview?.inPlace&&!item.groupBlocked&&_jsx(ContinuationOutcome,{review:item.review.copyReview}),
                item.review?.copyReview&&!item.review.copyReview.inPlace&&!item.groupBlocked&&(scope.freshCycleId&&item.review.copyReview.changes.count===0&&!item.review.copyReview.loadReferences?.length?_jsx("p",{className:"wpb-type-support-muted",children:"Programming retained · starts with no logged workouts"}):_jsxs("details",{children:[
                    _jsx(UiSummary,{children:`View copy changes · ${item.review.copyReview.changes.count} changes${item.review.copyReview.loadReferences?.length?` · ${item.review.copyReview.loadReferences.length} physical load references`:""}`}),
                    _jsx(ProgramChangeDetails,{changes:item.review.copyReview.changes,loadReferences:item.review.copyReview.loadReferences,emptyText:"The reviewed copy retains the visible settings and layout."})
                ]})),
                (item.version!=null||item.review?.targetVersion!=null)&&_jsxs("details",{className:"wpb-save-review-details",children:[
                    _jsx(UiSummary,{children:"Programming version details"}),
                    item.version!=null&&_jsx("p",{className:"wpb-type-support-muted",children:"Saved programming version: "+item.version}),
                    item.review?.targetVersion!=null&&item.review.targetVersion!==item.version&&_jsx("p",{className:"wpb-type-support-muted",children:"Reviewed programming version: "+item.review.targetVersion})
                ]})
            ]},item.id)),
            scope.error&&!restartBlocked&&_jsx("p",{role:"alert",children:scope.error})
        ]})
    });
}

export function guardOptimizationGroups(items,groups,reviewed,cycles,cycleOptimizationGroupReason){
        let guarded=items;
        for(const group of groups){
            const owner=cycles.find(c=>c.id===group.id);
            const reason=!owner||programReviewKey(owner)!==group.evidence?'The cycle changed. Review it again.':cycleOptimizationGroupReason(owner,guarded,{reviewed});
            if(reason)guarded=guarded.map(item=>group.required.includes(item.id)?{...item,reason:reason,groupBlocked:true}:item);
        }
        return guarded;
}

export function buildFreshCycleRestartScope(cycle,context,legacyExercises){
    let reason='';
    try{reviewFreshCycleRestartSource(cycle,context,legacyExercises);}
    catch(error){reason=String(error?.message||'This cycle cannot safely be restarted.');}
    const items=(cycle.blockIds??[]).map((id,index)=>{
        const program=context.saved.find(p=>p.id===id);
        return {id,name:program?.blockLabel??program?.name??'Phase '+(index+1),
            version:programmingVersionFor(program),freshRestart:true,completedCopy:true,reason,
            retentionOptions:reason||!program?[]:optimizationRetentionOptions(program,[]),retainedExerciseKeys:[]};
    });
    return {items,groups:[],phase:'choose',freshRestart:true,freshCycleId:cycle.id,
        cycleName:cycle.name,error:reason||null,selectionUnits:null,selectedUnitIds:null};
}

export function buildOptimizationScope(ids,{saved,legacyStore,cycles,history,legacyCopyContext,optimizationBlockReason,cycleOptimizationGroupReason,freshRestart=false}){
        const all=[...saved,...(legacyStore.saved??[]).filter(p=>!saved.some(s=>s.id===p.id))];
        const wanted=new Set(ids??all.map(p=>p.id));
        const items=all.filter(p=>wanted.has(p.id)).map(p=>{
            const archived=!saved.some(s=>s.id===p.id),legacyCopy=p.engineSource!=='pursuit-next',completed=!archived&&completedOptimizationSource(p,{history,cycles});
            const restartCopy=freshRestart&&ids?.length===1&&!archived;
            const completedCopy=(completed||restartCopy)&&ids?.length===1;
            const reason=completedCopy?completedOptimizationCopyBlockReason(p,{...legacyCopyContext(),freshRestart:restartCopy}):completed?'Completed training is protected. Open this program individually to review an optimized copy.':legacyCopy?legacyOptimizationCopyBlockReason(p,legacyCopyContext()):optimizationBlockReason(p);
            const retentionOptions=!reason&&(restartCopy||!completedCopy&&(legacyCopy?linkedLegacyOptimization(p,legacyCopyContext()):p.nextEngine?.cycleTemplate?.preview!==true))?optimizationRetentionOptions(p,restartCopy?[]:history):[];
            return {id:p.id,name:p.name||'Untitled program',version:programmingVersionFor(p)??p.engineV??null,archived,legacyCopy,completedCopy,freshRestart:restartCopy,reason,retentionOptions,retainedExerciseKeys:[]};
        });
        const groups=cycles.filter(c=>!c.done&&Array.isArray(c.blockIds)&&(!ids||ids.length>1&&c.blockIds.every(id=>wanted.has(id))))
            .map(c=>({id:c.id,evidence:programReviewKey(c),required:c.blockIds.slice(c.activeBlock)}));
        const guarded=guardOptimizationGroups(items,groups,false,cycles,cycleOptimizationGroupReason);
        const selectionUnits=ids?null:buildOptimizationSelectionUnits(guarded,groups,cycles);
        return {items:guarded,groups,phase:'choose',freshRestart,selectionUnits,selectedUnitIds:selectionUnits?.map(unit=>unit.key)??null};
}

export function toggleOptimizationRetentionChoice(scope,id,key){
        if(!scope||scope.phase!=='choose')return scope;
        return {...scope,items:scope.items.map(item=>{
            if(item.id!==id||item.reason||!item.retentionOptions?.some(day=>day.exercises.some(ex=>ex.key===key)))return item;
            const selected=new Set(item.retainedExerciseKeys);
            if(selected.has(key))selected.delete(key);else selected.add(key);
            return {...item,retainedExerciseKeys:[...selected].sort()};
        })};
}


// The phase card leads with the proposed split; counts are secondary details.
export function CycleTransitionSummary({current,next,changes}) {
    const splitName=program=>publicSplitName(program?.config?.split,SPLITS[program?.config?.split]?.name)||"Custom";
    const from=splitName(current),to=splitName(next);
    const decision=next?.nextEngine?.cycleTemplate?.splitDecision;
    return _jsxs("div",{className:"wpb-ui-stack",children:[
        _jsx("p",{children:from===to?`Training split: ${to} · retained`:`Training split: ${from} → ${to} · proposed`}),
        decision?.mode==="goal_optimized"&&_jsx("p",{className:"wpb-type-support-muted",children:"The coach ranked compatible, audited weekly structures for this phase. This is a preview, not a change to your current workouts."}),
        _jsxs("details",{children:[
            _jsx(UiSummary,{children:"View exercise and volume changes"}),
            _jsx("p",{children:`${changes.retained} exercise identities retained · ${changes.added.length} added · ${changes.removed.length} removed`}),
            changes.before&&changes.after?_jsxs("dl",{className:"wpb-cycle-facts",children:[
                _jsx("dt",{children:`Weekly working sets · last work week (${changes.before.week}) → next week 1`}),_jsx("dd",{children:`${changes.before.sets} → ${changes.after.sets}`}),
                _jsx("dt",{children:"Overall planned rep range"}),_jsx("dd",{children:`${changes.before.repRange} → ${changes.after.repRange}`})
            ]}):_jsx("p",{className:"wpb-type-support-muted",children:"Complete comparable saved prescriptions are not available for this transition."}),
            changes.added.length>0&&_jsx("p",{className:"wpb-type-support-muted",children:"Added: "+changes.added.join(", ")}),
            changes.removed.length>0&&_jsx("p",{className:"wpb-type-support-muted",children:"Removed: "+changes.removed.join(", ")}),
            decision?.reason&&_jsx("p",{className:"wpb-type-support-muted",children:decision.reason})
        ]})
    ]});
}
