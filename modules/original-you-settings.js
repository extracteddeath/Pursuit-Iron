// Original You settings hierarchy, shared by both presentation routes. No training or persistence authority.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {ChevronRight,Dumbbell,Target,Timer,Heart,Clock,Palette,Settings2,HardDrive,Info} from 'lucide-react';
import {UiListItem,UiCard,UiSection} from './ui-primitives.js';
export const SettingsTitle = ({ children }) => _jsx("div", { className: "wpb-settings-title", children: children, role: "heading", "aria-level": 2 });
export function YouSettingsHub({ onGyms = null, onOpenSettings, onInjuries, injuryCount = 0, gymName, gymCount = 0, unit, loadMode, lastBackup, rowOptions = {} }) {
    if (!onOpenSettings) return null;
    const chevron = _jsx(ChevronRight, { size: 18, "aria-hidden": true });
    const row = (key, Icon, headline, supporting, onClick, extra = {}) => _jsx(UiListItem, { key, className: "wpb-you-settings-row", onClick,
        leading: _jsx(Icon, { size: 18, "aria-hidden": true }), headline, supporting, trailing: chevron, ...extra, ...rowOptions[key] });
    const days = lastBackup ? Math.floor((Date.now() - lastBackup) / 86400000) : null;
    const backup = days == null ? "Not backed up yet" : days < 1 ? "Backed up today" : `Backed up ${days} day${days === 1 ? "" : "s"} ago`;
    return _jsxs(UiSection, { className: "wpb-you-settings", "aria-label": "Settings", children: [
        _jsx(SettingsTitle, { children: "Training" }),
        _jsxs(UiCard, { className: "wpb-you-settings-group", children: [
            row("gyms", Dumbbell, "Gyms & equipment", `${gymName}${gymCount > 1 ? ` \u00B7 ${gymCount} saved` : ""}`, onGyms || (() => onOpenSettings("training"))),
            row("prefs", Target, "Training preferences", `${unit} \u00B7 ${loadMode === "rpe" ? "RPE" : "RIR"} \u00B7 experience, increments`, () => onOpenSettings("preferences")),
            row("workout", Timer, "During a workout", "Rest timer, warm-ups, haptics", () => onOpenSettings("workout")),
            onInjuries && row("injuries", Heart, "Injuries", injuryCount ? `${injuryCount} active` : "Log and track recovery", onInjuries, { "data-open-injuries": "true" })
        ] }),
        _jsx(SettingsTitle, { children: "App" }),
        _jsxs(UiCard, { className: "wpb-you-settings-group", children: [
            row("reminders", Clock, "Training reminders", "When to nudge you", () => onOpenSettings("reminders")),
            row("appearance", Palette, "Appearance", "Theme and colors", () => onOpenSettings("appearance")),
            row("engine", Settings2, "Training engine", "Current engine and available upgrade", () => onOpenSettings("engine")),
            row("data", HardDrive, "Data & backup", backup, () => onOpenSettings("data")),
            row("about", Info, "About Pursuit Iron", "What's new, support, diagnostics", () => onOpenSettings("about")),
            row("all", Settings2, "All settings", null, () => onOpenSettings(null), { "data-open-settings": "true" })
        ] })
    ] });
}
