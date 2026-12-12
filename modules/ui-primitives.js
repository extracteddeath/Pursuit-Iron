// Stateless shared UI. Screen state, navigation and training stay with their feature owners.
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from 'react/jsx-runtime';
import { createContext, forwardRef, useContext } from 'react';
import { Check, ChevronLeft, Search, X } from 'lucide-react';
import { navigateChoiceRow } from './ui-choice-navigation.js';

// R61 foundations pilot. These primitives own presentation and native button semantics only;
// navigation, saved choices, logging and scroll memory remain with their existing screen owners.
export const UiHeader = forwardRef(function UiHeader({ className = "", ...props }, ref) {
    return _jsx("div", { ...props, ref, className: `wpb-ui-header ${className}` });
});
// Root destinations share one app-bar anatomy. Deep screens keep their own Back action.
/* B1080: one search for the whole app. Root app bars read this context and add the same Search
   action, so every destination offers it without each screen wiring its own. */
export const RootSearchContext = createContext(null);
export function UiRootHeader({ title, titleClassName = "", actions, actionsClassName = "", children, className = "", onBack = null }) {
    const onSearch = useContext(RootSearchContext);
    if (onSearch) actions = [...(Array.isArray(actions) ? actions : actions ? [actions] : []),
        _jsx(UiAction, { variant: "icon", "data-icon-only": true, className: "wpb-root-search", onClick: onSearch, "aria-label": "Search", title: "Search", children: _jsx(Search, { size: 20, "aria-hidden": true }) }, "search")];
    return _jsxs("header", { className: `wpb-root-header ${className}`, children: [
        _jsxs("div", { className: "wpb-root-title-row", children: [
            onBack && _jsx(UiAction, { variant: "icon", "data-icon-only": true, className: "hit wpb-root-back", onClick: onBack, "aria-label": "Back", children: _jsx(ChevronLeft, { size: 20 }) }),
            _jsx("h1", { className: `wpb-screen-title ${titleClassName}`, children: title }),
            actions && _jsx("div", { className: `wpb-root-actions ${actionsClassName}`, children: actions })
        ] }), children
    ] });
}
// Canonical surface owner: preserve each caller's existing DOM tag, aria state, and feature classes.
export const UiCard = forwardRef(function UiCard({ as: Element = "div", className = "", tone, ...props }, ref) {
    // Tone is a design-system surface role, not an arbitrary screen-specific style.
    // Keep the same native tag, props and caller class for existing card consumers.
    return _jsx(Element, { ...props, ref, ...(tone ? { "data-surface": tone } : {}),
        className: `wpb-ui-card ${className}`.trim() });
});
// Inline consent/review layout uses the same shared action and card owners.
// Native tag, refs, data hooks, focus semantics and all supplied content are
// preserved. No confirmation or state mutation is owned by this component.
export const UiReviewBody = forwardRef(function UiReviewBody({ className = "", ...props }, ref) {
    return _jsx("div", { ...props, ref, className: `wpb-ui-review-body ${className}`.trim() });
});
// Metric anatomy is shared across destinations; each caller retains its existing
// class names, visible value/label order, formatting, and optional context.
// This component introduces no CSS owner or data dependency, and never changes
// number formatting or layout geometry. The screen owns the metric data.
export function UiMetric({
    as: Element = "div", className = "", label, value, context = null,
    labelFirst = false, labelClassName = "", valueClassName = "",
    contextClassName = "", labelProps = {}, valueProps = {}, contextProps = {},
    ...props
}) {
    const valueNode = _jsx("div", { ...valueProps, className: valueClassName, children: value });
    const labelNode = _jsx("div", { ...labelProps, className: labelClassName, children: label });
    const children = labelFirst ? [labelNode, valueNode] : [valueNode, labelNode];
    if (context != null)
        children.push(_jsx("div", { ...contextProps, className: contextClassName, children: context }));
    return _jsxs(Element, { ...props, className: `wpb-ui-metric ${className}`.trim(), children });
}


// Shared native-form owner: gym and workout controls keep their labels and state,
// while one component supplies the canonical editable field anatomy.
export const UiSummary = forwardRef(function UiSummary({ variant, className, ...props }, ref) {
    // Opt-in disclosure anatomy for ordinary destination content. Existing
    // compact workout and feature-specific summaries keep their native layout.
    const classes = [className, variant === 'disclosure' ? 'wpb-ui-disclosure-summary' : variant === 'inline-disclosure' ? 'wpb-ui-disclosure-inline' : null].filter(Boolean).join(' ');
    return _jsx('summary', { ...props, ...(classes ? { className: classes } : {}), ref });
});

// `bare` is Compose BasicTextField: same shared field semantics, no container decoration, for
// cells whose geometry the screen owns (workout set loads/reps, inline goal and history edits).
export const UiField = forwardRef(function UiField({ as: Element = "input", bare = false, className = "", ...props }, ref) {
    return _jsx(Element, { ...props, ref, className: `${bare ? "wpb-ui-basic-field" : "wpb-ui-control"} ${className}`.trim() });
});

export const UiAction = forwardRef(function UiAction({ as: Element = "button", variant = "secondary", className = "", ...props }, ref) {
    // Components own static visual properties; only runtime-measured styles are forwarded.
    // `as: "a"` keeps a real link (e.g. an exercise video) on the same button anatomy.
    return _jsx(Element, { ...(Element === "button" ? { type: "button" } : {}), ...props, ref, className: `pressable wpb-ui-action ${className}`, "data-action": variant });
});
// Compose Surface(onClick): a custom-shaped clickable surface (a set cell, a day header, a week chip)
// that still shares the state layer, focus ring and press feedback with every other control.
export const UiClickable = forwardRef(function UiClickable({ as: Element = "button", className = "", ...props }, ref) {
    return _jsx(Element, { ...(Element === "button" ? { type: "button" } : {}), ...props, ref, className: `pressable wpb-ui-clickable ${className}`.trim() });
});
// One accessible 48px icon target for sheets, toolbars and standalone actions.
export const UiIconAction = forwardRef(function UiIconAction({ "aria-label": label, variant = "icon", ...props }, ref) {
    return _jsx(UiAction, { variant, "aria-label": label, "data-icon-only": true, ...props, ref });
});
// kind "filter" is the Compose FilterChip: 32dp visual (48 hit), 8dp corners, a leading check
// once selected; `icon` is its unselected leading icon (an AssistChip when nothing toggles).
export const UiChoice = forwardRef(function UiChoice({ selected, kind = "chip", className = "", label, caption, icon: Icon, children, ...props }, ref) {
    const lead = kind === "filter" && (selected ? _jsx(Check, { size: 16, "aria-hidden": true, className: "wpb-ui-chip-icon" })
        : Icon ? _jsx(Icon, { size: 16, "aria-hidden": true, className: "wpb-ui-chip-icon" }) : null);
    return _jsx("button", { type: "button", ...props, ref, className: `pressable wpb-ui-choice ${className}`, "data-choice-kind": kind, "aria-pressed": !!selected,
        children: kind === "summary" ? _jsxs(_Fragment, { children: [
            _jsx("span", { className: "wpb-ui-choice-label", children: label }),
            caption != null && _jsx("span", { className: "mono wpb-ui-choice-caption", children: caption })
        ] }) : lead ? _jsxs(_Fragment, { children: [lead, children] }) : children });
});
// Compose AssistChip: the action sibling of the filter chip (same 8dp shape,
// outline, 48px target and press morph), with a leading accent icon. It is an
// action, so it never carries aria-pressed. emphasis "tonal" marks the one
// suggested next step in a row (e.g. an available upgrade).
export const UiAssistChip = forwardRef(function UiAssistChip({ icon: Icon, trailingIcon: Trailing, emphasis, className = "", children, ...props }, ref) {
    return _jsxs("button", { type: "button", ...props, ref, className: `pressable wpb-ui-assist-chip ${className}`.trim(), "data-emphasis": emphasis || undefined, children: [
        Icon && _jsx(Icon, { size: 18, "aria-hidden": true, className: "wpb-ui-chip-icon" }),
        _jsx("span", { className: "wpb-ui-assist-chip-label", children }),
        Trailing && _jsx(Trailing, { size: 16, "aria-hidden": true, className: "wpb-ui-chip-trailing" })
    ] });
});
// A wrapping row of chips with the scale gap.
export const UiChipRow = forwardRef(function UiChipRow({ className = "", ...props }, ref) {
    return _jsx("div", { ...props, ref, className: `wpb-ui-action-chips ${className}`.trim() });
});
// Compose ListItem anatomy: leading slot, overline/headline/supporting text, trailing slot. Renders
// a native button when it has an action, so rows never need their own one-off button styles.
export const UiListItem = forwardRef(function UiListItem({ leading, overline, headline, supporting, trailing, onClick, className = "", ...props }, ref) {
    const Element = onClick ? "button" : "div";
    return _jsxs(Element, { ...(onClick ? { type: "button", onClick } : {}), ...props, ref,
        className: `${onClick ? "pressable " : ""}wpb-ui-list-item ${className}`.trim(), children: [
            leading != null && _jsx("span", { className: "wpb-ui-list-leading", children: leading }),
            _jsxs("span", { className: "wpb-ui-list-content", children: [
                overline && _jsx("span", { className: "wpb-ui-list-overline", children: overline }),
                _jsx("span", { className: "wpb-ui-list-headline", children: headline }),
                supporting && _jsx("span", { className: "wpb-ui-list-supporting", children: supporting })
            ] }),
            trailing != null && _jsx("span", { className: "wpb-ui-list-trailing", children: trailing })
        ] });
});
// Compose LinearWavyProgressIndicator: the completed part is a wave, the rest a flat track
// separated by a gap and ended by a stop dot. Pure SVG; the wave flattens under reduced motion.
export function UiWavyProgress({ value = 0, max = 1, label, className = "", ...props }) {
    const pct = Math.max(0, Math.min(1, max ? value / max : 0));
    const W = 240, H = 12, mid = H / 2, amp = 3, wave = 20, end = Math.round(pct * 100) / 100 * W;
    let d = `M0 ${mid}`;
    for (let x = 0; x < end; x += wave / 2) {
        const nx = Math.min(end, x + wave / 2), up = Math.round(x / (wave / 2)) % 2 === 0;
        d += ` Q${(x + nx) / 2} ${up ? mid - amp * 2 : mid + amp * 2} ${nx} ${mid}`;
    }
    return _jsx("div", { ...props, role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100,
        "aria-valuenow": Math.round(pct * 100), className: `wpb-ui-wavy ${className}`.trim(), children:
        _jsxs("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", "aria-hidden": true, children: [
            pct < 1 && _jsx("line", { className: "wpb-ui-wavy-track", x1: Math.min(W, end + 8), x2: W - 4, y1: mid, y2: mid }),
            pct < 1 && _jsx("circle", { className: "wpb-ui-wavy-stop", cx: W - 2, cy: mid, r: 2 }),
            end > 0 && _jsx("path", { className: "wpb-ui-wavy-active", d })
        ] }) });
}
// Compose-style inline banner: leading icon, title and supporting text, one action. Home's injury
// card and the workout's protection notice share it instead of each owning a flex row.
export function UiBanner({ as: Element = "div", icon: Icon, title, children, actionLabel, onAction, actionVariant = "tonal", className = "", ...props }) {
    return _jsxs(Element, { ...props, className: `wpb-ui-banner ${className}`.trim(), children: [
        Icon && _jsx("span", { className: "wpb-ui-banner-icon", "aria-hidden": true, children: _jsx(Icon, { size: 18 }) }),
        _jsxs("span", { className: "wpb-ui-banner-copy", children: [
            title && _jsx("strong", { className: "wpb-ui-banner-title", children: title }),
            children && _jsx("span", { className: "wpb-ui-banner-text", children })
        ] }),
        actionLabel && _jsx(UiAction, { variant: actionVariant, className: "wpb-ui-banner-action", onClick: onAction, children: actionLabel })
    ] });
}
// One stat tile: value (with optional change badge) over a label, as a description-list pair.
export function UiStatTile({ value, label, delta, deltaLabel, className = "", ...props }) {
    return _jsxs("div", { ...props, className: `wpb-ui-stat ${className}`.trim(), children: [
        _jsx("dt", { className: "wpb-ui-stat-label", children: label }),
        _jsxs("dd", { className: "mono wpb-ui-stat-value", children: [value, delta != null && delta !== 0 && _jsxs("span", {
            className: "wpb-ui-stat-delta", "data-up": delta > 0 ? "true" : "false", "aria-label": deltaLabel,
            children: [delta > 0 ? "\u25B2" : "\u25BC", Math.abs(delta), "%"] })] })
    ] });
}
// M3 search bar: one pill container (role=search) with a leading search icon and a bare field. The
// field ref and every input prop (value, onChange, autoFocus, aria-label) pass straight to the input.
export const UiSearchField = forwardRef(function UiSearchField({ className = "", onClear = null, clearLabel = "Clear search", ...props }, ref) {
    // Trailing clear action (M3 search bar trailing icon) appears only while there is a query.
    const hasQuery = props.value != null && String(props.value) !== "";
    return _jsxs("div", { role: "search", className: `wpb-ui-search ${className}`.trim(), children: [
        _jsx(Search, { size: 18, "aria-hidden": true, className: "wpb-ui-search-icon" }),
        _jsx("input", { type: "search", enterKeyHint: "search", autoComplete: "off", ...props, ref, className: "wpb-ui-basic-field wpb-ui-search-input" }),
        onClear && hasQuery && _jsx(UiIconAction, { "aria-label": clearLabel, className: "wpb-ui-search-clear", onClick: onClear, children: _jsx(X, { size: 18, "aria-hidden": true }) })
    ] });
});
// Page section title (M3 title-large role inside a screen): "Schedule overview", "Training roadmap",
// "Recent records", "Tools", "All programs". Screens keep spacing on their own class only.
export const UiSectionTitle = forwardRef(function UiSectionTitle({ as: Element = "h2", className = "", ...props }, ref) {
    return _jsx(Element, { ...props, ref, className: `wpb-ui-section-title ${className}`.trim() });
});
// M3 overline: the one kicker above a title ("Up next · Today", "Strength score"). Accent tone marks
// the screen's subject; neutral labels a value or group. Screens keep only layout on their own class.
export const UiOverline = forwardRef(function UiOverline({ as: Element = "div", tone = "accent", className = "", ...props }, ref) {
    return _jsx(Element, { ...props, ref, "data-tone": tone, className: `wpb-ui-overline ${className}`.trim() });
});
// Status tag: a short, non-interactive state label ("Now", "Next", "Current", "Key lift"). Accent for the
// live/primary state, neutral for everything else. Identifiers (superset A1) and chips are not tags.
export const UiTag = forwardRef(function UiTag({ as: Element = "span", tone = "neutral", className = "", ...props }, ref) {
    return _jsx(Element, { ...props, ref, "data-tone": tone, className: `wpb-ui-tag ${className}`.trim() });
});
export const UiStatus = forwardRef(function UiStatus({ className = "", children, ...props }, ref) {
    // Static guidance is not a live announcement. Dynamic save/failure announcements keep their
    // existing status owner rather than repeating every time a view mounts.
    return _jsx("div", { ...props, ref, className: `wpb-ui-status ${className}`, children });
});
export const UiSection = forwardRef(function UiSection({ className = "", ...props }, ref) {
    return _jsx("section", { ...props, ref, className: `wpb-ui-section ${className}` });
});


// One header anatomy for Program sheets. A caller may retain its original native
// header/div tag, heading, close action, accessibility attributes and feature classes.
// Styling stays with the existing wpb-ui-sheet-heading CSS role.
export const UiSheetHeading = forwardRef(function UiSheetHeading({ as: Element = "div", className = "", ...props }, ref) {
    const names = className.trim().split(/\s+/).filter(Boolean);
    const classes = names.includes("wpb-ui-sheet-heading")
        ? className : `wpb-ui-sheet-heading ${className}`.trim();
    return _jsx(Element, { ...props, ref, className: classes });
});

// Stateless close control for Program sheets and dialogs; each feature owns
// its dismissal/confirmation state. Dialog chrome retains the existing paint.
export const UiSheetClose = forwardRef(function UiSheetClose({ className = "", "aria-label": label = "Close",
    variant, chrome = "sheet", iconSize = 18, ...props }, ref) {
    const children = _jsx(X, { size: iconSize, "aria-hidden": true });
    if (variant) return _jsx(UiIconAction, { variant, ...props, ref,
        "aria-label": label, className: `hit wpb-sheet-close ${className}`, children });
    return _jsx("button", { type: "button", ...props, ref, "aria-label": label,
        className: `pressable hit ${chrome === "dialog" ? "" : "wpb-sheet-close "}wpb-ui-sheet-close ${className}`,
        children });
});


// One labeled family of mutually exclusive choices. This uses native buttons and
// aria-pressed (a group of toggle choices, not an ARIA tablist), so screen owners
// only supply options and changes. The existing .wpb-segmented track owns geometry.
export const UiSegmented = forwardRef(function UiSegmented({ label, options, value, onChange, className = "" }, ref) {
    return _jsx("div", { ref, role: "group", "aria-label": label,
        className: `wpb-segmented ${className}`.trim(),
        onKeyDown: event => navigateChoiceRow(event, index => onChange(options[index][0])),
        children: options.map(([key, text]) => _jsx(UiChoice, {
            kind: "tab", selected: Object.is(value, key),
            onClick: () => onChange(key), children: text
        }, String(key))) });
});
/* Compose Material 3 1.5 WavyCircularProgressIndicator. The active arc is a sine-modulated
   circle; the flat track resumes after a small gap, so the two never touch. The svg starts at
   3 o'clock; owners rotate it -90deg to start at the top. Paths are memoised per geometry. */
const wavyRingPaths = new Map();
function wavyRingPath(radius, amplitude, waves) {
    const key = `${radius}:${amplitude}:${waves}`;
    let d = wavyRingPaths.get(key);
    if (!d) {
        const steps = 240, points = [];
        for (let i = 0; i <= steps; i += 1) {
            const angle = (i / steps) * Math.PI * 2;
            const r = radius + amplitude * Math.sin(waves * angle);
            points.push(`${(32 + r * Math.cos(angle)).toFixed(2)} ${(32 + r * Math.sin(angle)).toFixed(2)}`);
        }
        d = `M${points.join(" L")}`;
        wavyRingPaths.set(key, d);
    }
    return d;
}
export const UiWavyRing = forwardRef(function UiWavyRing({ value = 0, className = "", ...props }, ref) {
    const v = Math.max(0, Math.min(100, Number(value) || 0));
    const gap = v > 0 && v < 100 ? 4 : 0;
    return _jsxs("svg", { ...props, ref, viewBox: "0 0 64 64", className: `wpb-ui-wavy-ring ${className}`.trim(), children: [
        v < 100 && _jsx("circle", { cx: 32, cy: 32, r: 27, pathLength: 100, className: "wpb-ui-wavy-ring-track",
            strokeDasharray: `${Math.max(0, 100 - v - gap * 2)} 100`, strokeDashoffset: -(v + gap) }),
        v > 0 && _jsx("path", { d: wavyRingPath(27, 1, 10), pathLength: 100, className: "wpb-ui-wavy-ring-fill",
            strokeDasharray: `${v} 100` })
    ] });
});
