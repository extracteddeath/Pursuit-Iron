// Program revision/restore/save presentation. Program state and persistence remain in App; training calculations remain in the canonical domain API.
import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';
import { useMemo } from 'react';
import { UiAction, UiCard, UiStatus, UiSheetClose, UiSheetHeading } from './ui-primitives.js';
import { fmtSets, programChangeLabels, PROG_STYLES } from './engine-api.js';
import { reviewProgramChanges } from './program-review.js';
import { SessionChoiceDialog } from './session-choice-dialog.js';
import { useProgramSheetFocus } from './program-sheet-focus.js';

export function ProgramChangeDetails({ changes, emptyText, loadReferences = [] }) {
    return _jsxs('div', { className: 'wpb-program-change-details', children: [
            changes.config.map((change, index) => _jsxs("div", { className: "wpb-program-review-setting", children: [
                _jsx("strong", { children: change.label }), _jsx("span", { children: `${change.before} → ${change.after}` })] }, index)),
            changes.days.map(day => _jsxs("section", { className: "wpb-program-review-day", children: [
                _jsx("h3", { children: day.label }),
                day.beforeMinutes !== day.afterMinutes && _jsx("p", { children: `Week 1 estimate: ${day.beforeMinutes} → ${day.afterMinutes} min` }),
                day.rows.map((row, index) => _jsxs("article", { className: "wpb-program-review-row", children: [
                    _jsx("strong", { children: row.name }), _jsx("small", { children: row.kind }),
                    _jsx("div", { className: "wpb-program-review-columns", children: [['Before', row.before], ['After', row.after]].map(([label, lines]) =>
                        _jsxs("div", { children: [_jsx("h4", { children: label }), ...lines.map((line, i) => _jsx("p", { children: line }, i))] }, label)) })] }, `${row.id}:${index}`))] }, day.id)),
            !changes.count && _jsx('p', { children: emptyText }),
            loadReferences.length>0&&_jsxs("details",{className:"wpb-save-review-details",children:[
                _jsx("summary",{children:"Previous physical loads · "+loadReferences.length+" matched day/exercise references"}),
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
            _jsx("summary",{children:`Week ${week.before.week} · ${week.before.sets} → ${week.after.sets} sets · ${week.changes.length} exercise changes`}),
            ...week.after.sessions.map(day=>{
                const prior=week.before.sessions.find(d=>d.day===day.day);
                return _jsx("p",{className:"wpb-type-support-muted",children:`${day.label}: ${Math.round(prior?.estimatedMinutes ?? 0)} → ${Math.round(day.estimatedMinutes)} min`},day.day);
            }),
            ...(week.regionChanges??[]).map(row=>_jsx("p",{className:"wpb-type-support-muted",children:`${row.region.replaceAll('_',' ')}: ${fmtSets(row.before)} → ${fmtSets(row.after)} regional sets`},'region-'+row.region)),
            ...(week.frequencyChanges??[]).map(row=>_jsx("p",{className:"wpb-type-support-muted",children:`${row.name}: ${row.before} → ${row.after} training days per week`},'frequency-'+row.exerciseId)),
            ...week.changes.map((change,i)=>_jsxs("article",{className:"wpb-program-review-row",children:[
                _jsx("strong",{children:(change.after??change.before).name}),
                change.changedFields?.includes('slot')&&_jsx("p",{className:"wpb-type-support-muted",children:`Exercise order: ${change.before.slot+1} → ${change.after.slot+1}`}),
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
    const changes = useMemo(() => review.remainingRefresh ? null : reviewProgramChanges(review.before, review.after), [review]);
    if (review.remainingRefresh) return _jsx(SessionChoiceDialog,{title:review.title,onClose,dismissible:!review.saving,className:"wpb-program-revision",footer:_jsxs("div",{className:"wpb-program-revision-footer",children:[_jsx(UiAction,{disabled:!!review.saving,onClick:onClose,children:"Keep current plan"}),!review.readOnly&&_jsx(UiAction,{variant:"primary",disabled:!!review.saving,onClick:onApply,"data-apply-program-review":true,children:review.saving?"Saving…":review.remainingRefresh.mode==='manual_week'?"Apply week targets":"Apply remaining changes"})]}),children:_jsxs("div",{"data-program-review":true,children:[_jsx("p",{className:"wpb-program-review-status",children:"Preview · nothing has changed"}),_jsx("p",{children:review.message}),review.saveError&&_jsx("p",{role:"alert",className:"wpb-program-review-status",children:review.saveError}),review.readOnly&&_jsx("p",{role:"status",className:"wpb-program-review-status",children:review.readOnlyReason}),_jsx(RemainingRefreshDetails,{refresh:review.remainingRefresh})]})});
    return _jsx(SessionChoiceDialog, { title: review.title, onClose, className: "wpb-program-revision", footer:
        _jsxs("div", { className: "wpb-program-revision-footer", children: [
            _jsx("button", { type: "button", onClick: onClose, className: "wpb-session-choice pressable", children: "Keep current plan" }),
            _jsx("button", { type: "button", onClick: onApply, "data-apply-program-review": true, className: "wpb-session-choice pressable", children: "Apply changes" })] }),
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
        program.layoutHistory.map((revision, index) => _jsxs("button", { type: "button", className: "wpb-session-choice pressable",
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
                        onClick: onClose, className: "wpb-save-review-close" })] }), _jsxs("div", { className: "wpb-scroll wpb-save-review-scroll wpb-ui-sheet-scroll", children: [_jsx("p", { className: "wpb-save-review-intro", children: "Review the saved programs affected. Completed workout history stays as logged." }), program.cycleId && _jsxs("fieldset", { className: "wpb-save-review-scope", children: [_jsx("legend", { className: "wpb-save-review-legend", children: "Apply exercise changes to" }), [["program", "This block only"], ["cycle", "Linked cycle blocks"]].map(([value, label]) => _jsxs("label", { className: "wpb-save-review-option", children: [_jsx("input", { type: "radio", name: "program-save-scope", value: value, checked: scope === value, onChange: () => onScope(value) }), label] }, value)), _jsx("div", { className: "wpb-save-review-help", children: "Linked blocks use the cycle's exercise-sharing rules. Only blocks listed below will change; each keeps its own training targets." })] }), _jsxs("div", { className: "wpb-save-review-count", children: [changes.length, " saved ", changes.length === 1 ? "program" : "programs", " will change"] }), detailedChanges.map(({ before, after, details }) => _jsxs("div", { className: "wpb-save-review-change", children: [_jsx("strong", { className: "wpb-save-review-name", children: after.name }), _jsx("div", { className: "wpb-save-review-summary", children: programChangeLabels(before, after).join(" · ") }),
            _jsxs('details', { className: 'wpb-save-review-details', children: [
                _jsx('summary', { children: 'View before and after' }),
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
            _jsx("summary",{children:"Technical details"}),
            _jsx("p",{className:"wpb-type-support-muted",children:reason})
        ]})
    ]});
}
// Presentation-only summary: use the exact reviewed weeks, not estimates
// from an obsolete generation snapshot or unsupported performance claims.
function OptimizationImpact({refresh}){
    const week=refresh?.weeks?.find(w=>w.changes.length||w.regionChanges?.length||w.frequencyChanges?.length)||refresh?.weeks?.[0];
    if(!week)return null;
    const minutes=side=>side.sessions.reduce((sum,day)=>sum+day.estimatedMinutes,0);
    const before=week.before,after=week.after;
    const added=week.changes.filter(x=>x.kind==='added').length,removed=week.changes.filter(x=>x.kind==='removed').length;
    const changed=week.changes.filter(x=>x.kind==='changed').length;
    return _jsxs("section",{"aria-label":"Reviewed training impact",className:"wpb-ui-stack","data-optimization-impact":true,children:[
        _jsx("strong",{children:`Week ${before.week} · reviewed training impact`}),
        _jsxs("dl",{className:"wpb-cycle-facts",children:[
            _jsx("dt",{children:"Weekly working sets"}),_jsx("dd",{children:`${before.sets} → ${after.sets}`}),
            _jsx("dt",{children:"Estimated weekly training time"}),_jsx("dd",{children:`${Math.round(minutes(before))} → ${Math.round(minutes(after))} min`}),
            _jsx("dt",{children:"Exercise prescriptions"}),_jsx("dd",{children:`${added} added · ${removed} removed · ${changed} updated`})
        ]}),
        ...(week.regionChanges??[]).slice(0,3).map(row=>_jsx("p",{className:"wpb-type-support-muted",children:`${row.region.replaceAll('_',' ')}: ${fmtSets(row.before)} → ${fmtSets(row.after)} credited sets`},row.region)),
        ...(week.frequencyChanges??[]).slice(0,3).map(row=>_jsx("p",{className:"wpb-type-support-muted",children:`${row.name}: ${row.before} → ${row.after} days/week`},row.exerciseId)),
        _jsx("p",{className:"wpb-type-support-muted",children:"These are changes in planned training, not a prediction of future results."})
    ]});
}
function OptimizationCopyImpact({review}){
    const changes=review.changes;
    return _jsxs("section",{"aria-label":"Reviewed plan impact",className:"wpb-ui-stack","data-optimization-impact":true,children:[
        _jsx("strong",{children:review.inPlace?"Continue your saved plan":"Create a separate optimized plan"}),
        _jsx("p",{children:`${changes.count} reviewed differences · ${changes.days.length} training days with changes`}),
        _jsx("p",{className:"wpb-type-support-muted",children:review.inPlace?"Original identity and completed workouts stay protected.":"Your original plan stays available and will not be replaced."}),
        review.loadReferences?.length>0&&_jsx("p",{className:"wpb-type-support-muted",children:`${review.loadReferences.length} verified historical load references · not new targets`})
    ]});
}
export function ProgrammingOptimizationReview({scope,onClose,onPreview,onApply,onSelection}) {
    const ready=scope.items.filter(i=>i.review&&!i.reason);
    const choosing=scope.phase==='choose';
    const selected=new Set(scope.selectedIds??scope.items.map(i=>i.id));
    const selectable=choosing&&scope.selectionEnabled&&onSelection;
    const eligible=scope.items.filter(i=>!i.reason&&selected.has(i.id));
    const current=scope.items.filter(i=>i.review?.noChange&&!i.groupBlocked);
    const attention=scope.items.filter(i=>i.reason&&(i.groupBlocked||!i.review?.noChange));
    const groups=[...new Set(scope.items.filter(i=>i.groupBlocked).map(i=>i.reason))];
    return _jsx(SessionChoiceDialog,{
        title:"Optimize programming",
        className:"wpb-program-revision",
        footer:_jsxs("div",{className:"wpb-program-revision-footer",children:[
            _jsx(UiAction,{disabled:scope.saving||scope.phase==="preparing",onClick:onClose,children:"Keep current programming"}),
            choosing&&_jsx(UiAction,{variant:"primary",disabled:!eligible.length,onClick:onPreview,children:"Review available upgrades"}),
            scope.phase==="review"&&_jsx(UiAction,{variant:"primary",disabled:scope.saving||!ready.length,onClick:onApply,children:scope.saving?"Saving…":"Apply reviewed upgrades"})
        ]}),
        dismissible:!scope.saving&&scope.phase!=="preparing",
        onClose:()=>{if(!scope.saving&&scope.phase!=="preparing")onClose();},
        children:_jsxs("div",{className:"wpb-ui-stack",children:[
            _jsx("p",{className:"wpb-type-body-muted",children:scope.phase==="review"
                ?(ready.length?"Review complete. Apply only the available changes.":current.length===scope.items.length
                    ?"Your reviewed programs are up to date. Nothing needs to change."
                    :"No upgrades can be applied yet. Your current programming is unchanged.")
                :"Review changes to exercises, sets, reps and recovery before applying. Your completed workouts and manual targets stay protected."}),
            _jsx("p",{className:"wpb-type-support-muted",children:scope.scopeLabel??"Review this programming"}),
            choosing&&scope.groups?.length>0&&_jsx("p",{className:"wpb-type-support-muted",children:"Current and upcoming blocks in each selected cycle are reviewed together. Completed blocks remain unchanged."}),
            scope.excludedCount>0&&_jsx("p",{className:"wpb-type-support-muted",children:`${scope.excludedCount} unselected programs will stay unchanged.`}),
            selectable&&_jsxs("div",{className:"wpb-ui-stack",children:[_jsx("strong",{children:"Choose programs or cycles"}),_jsx("p",{className:"wpb-type-support-muted",children:"Selecting a cycle includes its current and upcoming blocks."}),_jsx(UiAction,{variant:"text",onClick:()=>onSelection(null),children:selected.size?"Clear selection":"Select all eligible"})]}),
            _jsx(UiStatus,{children:scope.phase==="review"
                ?`${ready.length} ready · ${current.length} up to date · ${attention.length} need attention`
                :`${eligible.length} eligible ${eligible.length===1?"program":"programs"} selected`}),
            ...groups.map(reason=>_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card",children:[
                _jsx("strong",{children:"Cycle needs attention"}),
                _jsx("p",{className:"wpb-type-support-muted",children:"Current and future blocks are reviewed together. No part of this blocked cycle will be changed."}),
                _jsx(OptimizationReason,{reason})
            ]},reason)),
            ...scope.items.map(item=>_jsxs(UiCard,{as:"section",className:"wpb-cycle-info-card",children:[
                _jsx("strong",{children:item.name}),
                selectable&&!item.reason&&_jsx("label",{className:"wpb-ui-stack",children:_jsxs("span",{children:[_jsx("input",{type:"checkbox",checked:selected.has(item.id),onChange:()=>onSelection(item.id),"aria-label":"Include "+item.name})," Include in review"]})}),
                _jsx("p",{role:"status",children:item.groupBlocked?(item.review?.noChange?"Up to date · cycle blocked":"Cycle blocked"):item.review?.noChange?"Up to date":item.reason?"Needs attention":item.review?"Ready to apply":"Available for review"}),
                item.reason&&!item.groupBlocked&&!item.review?.noChange&&_jsx(OptimizationReason,{reason:item.reason}),
                item.review&&!item.review.noChange&&!item.groupBlocked&&_jsx("p",{className:"wpb-type-support-muted",children:item.review.message}),
                item.review&&!item.reason&&_jsx(OptimizationImpact,{refresh:item.review.remainingRefresh}),
                item.review?.copyReview&&!item.groupBlocked&&_jsx(OptimizationCopyImpact,{review:item.review.copyReview}),
                item.version!=null&&_jsxs("details",{children:[_jsx("summary",{children:"Programming version"}),_jsx("p",{children:"Saved: "+item.version}),item.review?.targetVersion!=null&&_jsx("p",{children:"Reviewed: "+item.review.targetVersion})]}),
                item.review?.remainingRefresh&&!item.review.noChange&&!item.groupBlocked&&_jsxs("details",{children:[
                    _jsx("summary",{children:"View reviewed training changes"}),
                    _jsx(RemainingRefreshDetails,{refresh:item.review.remainingRefresh})
                ]}),
                item.review?.copyReview&&!item.groupBlocked&&_jsxs("details",{children:[_jsx("summary",{children:item.review.copyReview.loadReferences?.length?"View reviewed plan · Previous physical loads":"View reviewed plan changes"}),_jsx(ProgramChangeDetails,{changes:item.review.copyReview.changes,loadReferences:item.review.copyReview.loadReferences,emptyText:"The reviewed copy retains the visible settings and layout."})]})
            ]},item.id)),
            scope.error&&_jsx("p",{role:"alert",children:scope.error}),
            scope.phase==="preparing"&&_jsx("p",{role:"status",children:"Preparing reviewed upgrades…"})
        ]})
    });
}
