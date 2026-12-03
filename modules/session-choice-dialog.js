// Shared accessible session dialog. Training state stays in feature owners.
// Program sheets and session dialogs use a single focus/keyboard behavior owner.
import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';
import { useId } from 'react';
import { UiSheetClose } from './ui-primitives.js';
import { useProgramSheetFocus } from './program-sheet-focus.js';

export function SessionChoiceDialog({ title, onClose, children, dismissible = true, className = "", footer = null, panelRef }) {
    // Protected sheets still consume Escape to prevent background workout shortcuts.
    const { attachPanel, onPanelKeyDown } = useProgramSheetFocus(onClose, panelRef, { dismissible });
    // The heading names the dialog (aria-labelledby), so a title may include an icon or several parts.
    const titleId = useId();
    const closeName = typeof title === "string" ? "Close " + title : "Close dialog";
    return _jsx("div", {
        className: "wpb-backdrop wpb-session-dialog-backdrop",
        onClick: ev => { if (dismissible && ev.target === ev.currentTarget) onClose(); },
        children: _jsxs("section", {
            ref: attachPanel, tabIndex: -1, role: "dialog", "aria-modal": "true",
            ...(typeof title === "string" ? { "aria-label": title } : { "aria-labelledby": titleId }),
            className: "wpb-session-dialog wpb-scroll " + className,
            onClick: ev => ev.stopPropagation(), onKeyDown: onPanelKeyDown,
            children: [
                _jsxs("div", { className: "wpb-session-dialog-heading", children: [
                    _jsx("h2", { id: titleId, children: title }),
                    dismissible && _jsx(UiSheetClose, { chrome: "dialog", iconSize: 20,
                        "aria-label": closeName, onClick: onClose })
                ] }),
                children, footer
            ]
        })
    });
}
