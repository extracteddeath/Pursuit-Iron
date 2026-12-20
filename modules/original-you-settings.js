// Original You settings hierarchy, shared by both presentation routes. No training or persistence authority.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {ChevronRight,Dumbbell,Target,Timer,Heart,Clock,Palette,Settings2,HardDrive,Info,Share2,Award,Trophy,ChevronDown,Check} from 'lucide-react';
import {UiListItem,UiCard,UiSection,UiClickable,UiIconAction,UiWavyRing,UiOverline,UiWavyProgress,UiSummary} from './ui-primitives.js';
import {UiSheet} from './ui-sheet.js';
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

/* B892: Presentation-only Profile preferences. No history or training prescription mutation. */
const PROFILE_SHARE_CHOICES = Object.freeze([
    { id: "level", label: "Level" },
    { id: "strength", label: "Strength Score" },
    { id: "club", label: "Thousand Pound Club" },
    { id: "prs", label: "Personal records" },
    { id: "achievements", label: "Achievements" },
    { id: "streak", label: "Best streak" },
    { id: "favorites", label: "Favorite lifts" }
]);
const PROFILE_PREFERENCE_KEY = "wpb:profile-layout-v1";
function normalizeProfilePrefs(raw) {
    // B1030: Profile sections are fixed (card, strength link, achievements); a stored order or
    // hidden list from the old arrangeable Profile is read and dropped.
    const shareAvailable = PROFILE_SHARE_CHOICES.map(x => x.id);
    let share = [...new Set(Array.isArray(raw?.share) ? raw.share.filter(x => shareAvailable.includes(x)) : ["strength", "streak"])];
    if (!share.length) share = [shareAvailable[0]];
    const cardName = typeof raw?.cardName === "string" ? raw.cardName.slice(0, 60) : "";
    const favorites = [...new Set(Array.isArray(raw?.favorites) ? raw.favorites.filter(x => typeof x === "string" && x.length <= 100) : [])].slice(0, 3);
    return { share, cardName, favorites };
}
function readProfilePrefs() {
    try { return normalizeProfilePrefs(JSON.parse(localStorage.getItem(PROFILE_PREFERENCE_KEY) || "null")); }
    catch { return normalizeProfilePrefs(null); }
}

// The existing presentation-only key is the sole owner of display-name
// edits. Merge current preferences, including old sharing/favorite choices.
// A failed write leaves the displayed saved name unchanged.
export function saveProfileCardName(name,storage=globalThis.localStorage){
    if(typeof name!=='string'||name.trim().length>60)return {persisted:false,reason:'INVALID_DISPLAY_NAME'};
    try{
        const current=normalizeProfilePrefs(JSON.parse(storage.getItem(PROFILE_PREFERENCE_KEY)||'null'));
        const value={...current,cardName:name.trim()};
        storage.setItem(PROFILE_PREFERENCE_KEY,JSON.stringify(value));
        return {persisted:true,value};
    }catch{return {persisted:false,reason:'DISPLAY_NAME_STORAGE_UNAVAILABLE'};}
}
// Both profile routes share the existing presentation preference key.
// No workouts, goals, history or progression are written by this editor.
export function saveProfileShareChoices(share,favorites,storage=globalThis.localStorage){
    if(!Array.isArray(share)||!share.length||new Set(share).size!==share.length||
        share.some(id=>!PROFILE_SHARE_CHOICES.some(c=>c.id===id))||
        !Array.isArray(favorites)||favorites.length>3||new Set(favorites).size!==favorites.length||
        favorites.some(id=>typeof id!=='string'||!id.length||id.length>100))
        return {persisted:false,reason:'INVALID_PROFILE_SHARE_CHOICES'};
    try{
        const current=normalizeProfilePrefs(JSON.parse(storage.getItem(PROFILE_PREFERENCE_KEY)||'null'));
        const value={...current,share:[...share],favorites:[...favorites]};
        storage.setItem(PROFILE_PREFERENCE_KEY,JSON.stringify(value));
        return {persisted:true,value};
    }catch{return {persisted:false,reason:'PROFILE_SHARE_STORAGE_UNAVAILABLE'};}
}
export {PROFILE_SHARE_CHOICES,PROFILE_PREFERENCE_KEY,normalizeProfilePrefs,readProfilePrefs};

// Ordered chart pins are presentation preferences, not training identities.
// Keep the incumbent key intact for original-app recovery; a new device-local
// preference is created only after an explicit Save.
export const ORIGINAL_CHART_PIN_KEY='wpb:chart-favorites-v1';
export const REWRITE_CHART_PIN_KEY='wpb:rewrite-chart-pins-v1';
const validPins=ids=>Array.isArray(ids)&&ids.length<=50&&new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'&&id.length>0&&id.length<=160);
export function readChartPins(storage=globalThis.localStorage){
    try{
        const raw=storage.getItem(REWRITE_CHART_PIN_KEY),originalRaw=storage.getItem(ORIGINAL_CHART_PIN_KEY);
        const current=raw===null?[]:JSON.parse(raw);
        let original=null,originalIssue=false;
        try{if(originalRaw!==null){const value=JSON.parse(originalRaw);if(validPins(value))original=value;else originalIssue=true;}}
        catch{originalIssue=true;}
        return validPins(current)?{ready:true,raw,current,original,originalIssue}:{ready:false,current:[],original:null,originalIssue:true};
    }catch{return {ready:false,current:[],original:null,originalIssue:true};}
}
export function saveChartPins(ids,expectedRaw,storage=globalThis.localStorage){
    if(!validPins(ids))return {persisted:false,reason:'INVALID_CHART_PINS'};
    try{
        const before=readChartPins(storage);
        if(!before.ready||before.raw!==expectedRaw)return {persisted:false,reason:'CHART_PIN_PREFERENCES_CHANGED'};
        storage.setItem(REWRITE_CHART_PIN_KEY,JSON.stringify(ids));
        return {persisted:true,value:readChartPins(storage)};
    }catch{return {persisted:false,reason:'CHART_PIN_STORAGE_UNAVAILABLE'};}
}

export function ProfileShareCard({ rows }) {
    return _jsxs(UiCard, { as: "section", className: "wpb-profile-share-card", "aria-labelledby": "profile-share-heading", children: [
        _jsx("h2", { id: "profile-share-heading", className: "wpb-profile-share-heading", children: "On your share card" }),
        _jsx("dl", { className: "wpb-profile-card-metrics", children: rows.map(row => _jsxs("div", { "data-card-metric": row.id, children: [
            _jsx("dt", { children: row.label }),
            _jsx("dd", { children: row.lines?.length ? row.lines.map((line,i) => _jsx("span", { children: line }, i)) : row.value }),
        ] }, row.id)) }),
        _jsxs("details", { className: "wpb-profile-card-details", children: [
            _jsx(UiSummary, { children: "About these metrics" }),
            ...rows.map(row => _jsxs("p", { children: [_jsx("strong", { children: row.label + ": " }), row.detail] }, row.id))
        ] })
    ] });
}

const SHARE_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
function fitText(ctx, text, maxW) {
    const s = String(text == null ? "" : text);
    if (!s || maxW <= 0)
        return "";
    if (ctx.measureText(s).width <= maxW)
        return s;
    let lo = 0, hi = s.length;
    while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (ctx.measureText(s.slice(0, mid) + "…").width <= maxW)
            lo = mid;
        else
            hi = mid - 1;
    }
    return lo > 0 ? s.slice(0, lo).replace(/[\s,·-]+$/, "") + "…" : "…";
}
// The original card renderer receives only the explicit preview model.
export function exportProfileCard({rows,prefs,theme,coverage=''}) {
    if (typeof document === "undefined" || !Array.isArray(rows) || !rows.length) return false;
    const C = theme || {}, W = 1080, pad = 104, inner = W - pad * 2;
    const heights = rows.map(row => 142 + Math.max(0, (row.lines?.length || 1) - 1) * 42);
    const H = Math.max(1000, 400 + heights.reduce((a,b)=>a+b,0) + rows.length * 16 + 140);
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    const font = (weight, size) => { ctx.font = `${weight} ${size}px ${SHARE_FONT}`; };
    const text = (str, x, y, maxWidth = inner) => ctx.fillText(fitText(ctx, str, maxWidth), x, y);
    const round = (x,y,w,h,r) => { ctx.beginPath(); if(ctx.roundRect) ctx.roundRect(x,y,w,h,r); else ctx.rect(x,y,w,h); ctx.fill(); };
    const accent = C.accent || "#A78BFA";
    ctx.fillStyle = C.bg || "#100F14"; ctx.fillRect(0,0,W,H);
    ctx.fillStyle = C.card || "#201E25"; round(56,56,W-112,H-112,38);
    ctx.fillStyle = accent; round(56,56,W-112,14,7);
    ctx.textBaseline = "top";
    ctx.fillStyle = C.accentInk || accent; font(800,31); text("PURSUIT IRON",pad,128);
    ctx.fillStyle = C.text || "#F5F0E8"; font(800,66); text(prefs.cardName.trim() || "My training",pad,191);
    ctx.fillStyle = C.muted || "#AAA7B0"; font(500,23); text(coverage || "Built through every workout.",pad,281);
    let y = 360;
    rows.forEach((row,i) => {
        const h = heights[i];
        ctx.fillStyle = C.bg2 || "#2A2730"; round(pad,y,inner,h,20);
        ctx.fillStyle = C.accentInk || accent; font(800,20); text(row.label.toUpperCase(),pad+28,y+20,inner-56);
        ctx.fillStyle = C.text || "#F5F0E8"; font(750,30);
        (row.lines?.length ? row.lines : [row.value]).forEach((line,j) => text(line,pad+28,y+54+j*42,inner-56));
        ctx.fillStyle = C.muted || "#AAA7B0"; font(450,19); text(row.detail,pad+28,y+h-34,inner-56);
        y += h + 16;
    });
    ctx.fillStyle = C.muted || "#AAA7B0"; font(600,22); text("PURSUIT IRON · STRENGTH COACH",pad,H-115);
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = "pursuit-iron-profile.png";
    link.click();
    return true;
}

// Actual original identity, score and achievement surfaces; caller owns evidence and edits.
export function OriginalProfileIdentity({cardName='',bodyLabel,ageLabel,showShareCustomize=false,onEdit,onShare,editLabel,editDialog=true,disabled=false,nameAction=null}){
    return _jsxs("header", {
                                className: "wpb-profile-person",
                                children: [
                                    _jsx("span", { className: "wpb-profile-avatar", "aria-hidden": true, children: (cardName.trim()[0] || "Y").toUpperCase() }),
                                    _jsxs("div", { className: "wpb-profile-person-copy", children: [
                                        // The name leads; without one, the call to add it leads and the stats follow it.
                                        _jsx("h2", { className: "wpb-profile-name", children: cardName.trim() || "Your profile" }),
                                        _jsx("p", { className: "wpb-profile-card-caption", children: [bodyLabel, ageLabel].filter(Boolean).join(" \u00B7 ") }),
                                        _jsx(UiClickable, { type: "button", className: "wpb-profile-edit", "aria-haspopup": editDialog ? "dialog" : undefined, "aria-expanded": editDialog ? showShareCustomize : undefined, disabled,
                                            onClick: onEdit, children: editLabel ?? (cardName.trim() ? "Edit about you" : "Add your name and details") }),
                                        nameAction
                                    ] }),
                                    _jsx(UiIconAction, { type: "button", className: "wpb-profile-share-action", "aria-label": "Share profile",
                                        onClick: onShare, disabled: disabled || !onShare, title: onShare ? undefined : "Profile sharing is not yet connected",
                                        children: _jsx(Share2, { size: 20, "aria-hidden": true }) })
                                ]
                            });
}

export function OriginalProfileStrength({hasBodyweight,sscore,onSettings,onStrength,disabled=false,unavailableReason}){
    return !hasBodyweight && onSettings
                                ? _jsx(UiListItem, {
                                    className: "wpb-profile-strength-link wpb-profile-setup",
                                    onClick: onSettings,
                                    "aria-label": "Add bodyweight",
                                    leading: _jsx(Award, { size: 18, "aria-hidden": true }),
                                    headline: "Strength Score",
                                    supporting: "Add bodyweight to unlock", disabled,
                                    trailing: _jsx(ChevronRight, { size: 18, "aria-hidden": true })
                                })
                                : onStrength && _jsxs(UiClickable, { type: "button",
                                    className: "wpb-profile-strength-link wpb-profile-score-hero",
                                    onClick: onStrength, disabled,
                                    "aria-label": sscore ? `Strength standards. Strength score ${sscore.overall}, ${sscore.level}` : "Strength standards",
                                    children: [
                                        _jsxs("span", { className: "wpb-profile-score-ring", "aria-hidden": true, children: [
                                            _jsx(UiWavyRing, { value: sscore ? sscore.overall : 0 }),
                                            _jsx("b", { className: "mono", children: sscore ? sscore.overall : "\u2013" })] }),
                                        _jsxs("span", { className: "wpb-profile-score-copy", children: [
                                            _jsx(UiOverline, { as: "span", className: "wpb-profile-score-kicker", children: "Strength score" }),
                                            _jsx("span", { className: "wpb-profile-score-level", children: sscore ? sscore.level : "Strength standards" }),
                                            _jsx("span", { className: "wpb-profile-score-caption", children: sscore ? (sscore.weakest && sscore.strongest && sscore.weakest.key !== sscore.strongest.key ? `Strongest: ${sscore.strongest.label} \u00B7 build ${sscore.weakest.label}` : "Score history and the 1,000\u00A0lb club") : unavailableReason ?? "Log a weighted set for a supported lift" })] }),
                                        _jsx(ChevronRight, { size: 18, "aria-hidden": true })
                                    ]
                                });
}

export function OriginalProfileMilestones({ms,lvl,palette:C,showAchievements,setShowAchievements,setDetail,coverage}){
    const earned = ms.filter((m) => m.done);
    const fmt = (v, target) =>
        v == null ? "Unavailable" : target <= 5
            ? (Math.round(v * 100) / 100).toFixed(2).replace(/\.?0+$/, "") || "0"
            : v >= 1000
              ? `${Math.round(v / 1000)}k`
              : String(Math.round(v));
    const next = ms.filter((m) => !m.done && m.progress != null).sort((a, b) => b.progress - a.progress || a.target - b.target)[0];
    const groups = [];
    ms.forEach((m) => {
        const g = groups.find((x) => x.cat === m.cat);
        if (g) g.items.push(m);
        else groups.push({ cat: m.cat, items: [m] });
    });
    const remainingXp = Math.max(0, Math.round(lvl.xpForLevel - lvl.xpIntoLevel));
    // Build each section once per render; ordering/visibility only selects its existing element.
    const sectionContent = {
        level: _jsx(UiCard, { className: "wpb-profile-hero",
            children: _jsxs("div", {
                className: "wpb-profile-level-row",
                children: [
                    _jsx("div", {
                        className: "wpb-profile-level-mark",
                        children: _jsx("span", {
                            className: "mono wpb-profile-level-value",
                            children: lvl.level
                        })
                    }),
                    _jsxs("div", {
                        className: "wpb-profile-level-copy",
                        children: [
                            _jsx("div", { className: "wpb-profile-level-title", children: lvl.title }),
                            _jsxs("div", {
                                className: "wpb-profile-level-meta",
                                children: [
                                    "Level ",
                                    lvl.level,
                                    " \u00B7 ",
                                    remainingXp
                                        ? `${remainingXp} XP to level ${lvl.level + 1}`
                                        : `Level ${lvl.level + 1} ready`
                                ]
                            }),
                            _jsx(UiWavyProgress, { className: "wpb-profile-level-progress", label: `Level ${lvl.level} progress`, value: lvl.progress })
                        ]
                    })
                ]
            })
        }),
        achievements: _jsxs("section", {
            className: "wpb-profile-section wpb-profile-achievements",
            "aria-labelledby": "profile-achievements-title",
            children: [
                _jsxs("div", {
                    className: "wpb-profile-achievement-head",
                    children: [
                        _jsx("div", {
                            className: "wpb-profile-achievement-mark",
                            children: _jsx(Trophy, { size: 16, color: C.accentInk })
                        }),
                        _jsxs("div", {
                            className: "wpb-profile-copy",
                            children: [
                                _jsxs("div", {
                                    className: "wpb-profile-title-row",
                                    children: [
                                        _jsx("span", {
                                            className: "wpb-profile-section-label",
                                            id: "profile-achievements-title",
                                            role: "heading",
                                            "aria-level": 2,
                                            children: "Achievements"
                                        }),
                                        _jsxs("span", {
                                            className: "mono wpb-profile-achievement-total",
                                            children: [earned.length, "/", ms.length]
                                        })
                                    ]
                                }),
                                _jsx("div", {
                                    className: "wpb-profile-achievement-progress",
                                    role: "progressbar",
                                    "aria-label": "Achievement progress",
                                    "aria-valuemin": "0",
                                    "aria-valuemax": ms.length || 1,
                                    "aria-valuenow": earned.length,
                                    children: _jsx("div", {
                                        className: "wpb-profile-progress-fill",
                                        style: {
                                            width: `${ms.length ? Math.round((earned.length / ms.length) * 100) : 0}%`
                                        }
                                    })
                                })
                            ]
                        })
                    ]
                }),
                next &&
                    _jsxs(UiClickable, { onClick: () => setDetail(next),
                        className: "wpb-profile-next-achievement",
                        children: [
                            _jsx("div", { className: "wpb-profile-next-mark", children: next.icon }),
                            _jsxs("div", {
                                className: "wpb-profile-copy",
                                children: [
                                    _jsx("div", {
                                        className: "wpb-profile-target-caption",
                                        children: "Next target"
                                    }),
                                    _jsxs("div", {
                                        className: "wpb-profile-next-title-row",
                                        children: [
                                            _jsx("span", {
                                                className: "wpb-profile-target-name",
                                                children: next.label
                                            }),
                                            _jsxs("span", {
                                                className: "mono wpb-profile-target-value",
                                                children: [
                                                    fmt(next.value, next.target),
                                                    "/",
                                                    fmt(next.target, next.target)
                                                ]
                                            })
                                        ]
                                    }),
                                    _jsx("div", {
                                        className: "wpb-profile-target-progress",
                                        role: "progressbar",
                                        "aria-label": `${next.label} progress`,
                                        "aria-valuemin": 0,
                                        "aria-valuemax": 100,
                                        "aria-valuenow": Math.round(next.progress * 100),
                                        children: _jsx("div", {
                                            className: "wpb-profile-progress-fill",
                                            style: { width: `${Math.round(next.progress * 100)}%` }
                                        })
                                    })
                                ]
                            }),
                            _jsx(ChevronRight, {
                                className: "wpb-profile-fixed-icon",
                                size: 15,
                                color: C.faint
                            })
                        ]
                    }),
                _jsxs(UiClickable, { "data-has-next": !!next,
                    onClick: () => setShowAchievements((v) => !v),
                    className: "wpb-profile-achievement-toggle",
                    "aria-expanded": showAchievements,
                    children: [
                        showAchievements ? "Hide achievements" : `View all ${ms.length}`,
                        " ",
                        _jsx(ChevronDown, { className: "wpb-profile-toggle-chevron", size: 14 })
                    ]
                }),
                showAchievements &&
                    _jsx("div", {
                        className: "wpb-profile-achievement-board",
                        children: groups.map((g) => {
                            const gEarned = g.items.filter((m) => m.done).length;
                            return _jsxs(
                                "div",
                                {
                                    className: "wpb-profile-achievement-group",
                                    children: [
                                        _jsxs("div", {
                                            className: "wpb-profile-group-head",
                                            children: [
                                                _jsx("span", {
                                                    className: "wpb-profile-eyebrow",
                                                    children: g.cat
                                                }),
                                                _jsxs("span", {
                                                    "data-complete": gEarned === g.items.length,
                                                    className: "mono wpb-profile-group-total",
                                                    children: [gEarned, "/", g.items.length]
                                                })
                                            ]
                                        }),
                                        _jsx("div", {
                                            className: "wpb-profile-achievement-grid",
                                            children: g.items.map((m) =>
                                                _jsxs(
                                                    UiClickable,
                                                    {
                                                        "data-earned": m.done ? "1" : "0",
                                                        onClick: () => setDetail(m),
                                                        className: "wpb-profile-achievement-tile",
                                                        "aria-label": `${m.label}${m.done ? ", earned" : m.progress == null ? ", evidence unavailable" : ", locked"}`,
                                                        children: [
                                                            _jsx("div", {
                                                                className: "wpb-profile-badge-mark",
                                                                children: m.icon
                                                            }),
                                                            _jsx("div", {
                                                                className: "wpb-profile-badge-label",
                                                                children: m.label
                                                            }),
                                                            !m.done &&
                                                                _jsxs("div", {
                                                                    className:
                                                                        "mono wpb-profile-badge-progress",
                                                                    children: [
                                                                        m.value == null ? "Evidence unavailable" : `${fmt(m.value, m.target)}/${fmt(m.target, m.target)}`
                                                                    ]
                                                                })
                                                        ]
                                                    },
                                                    m.id
                                                )
                                            )
                                        })
                                    ]
                                },
                                g.cat
                            );
                        })
                    })
            ]
        })
    };

    return _jsxs('div',{'data-profile-level':lvl.level,'data-profile-milestone-total':ms.length,'data-profile-milestone-earned':earned.length,children:[
        coverage==='partial_replay_history' && _jsx('p',{className:'wpb-layout-support-600',children:'Verified replay history only. Earlier archived training is not included in these levels or achievements.'}),
        _jsxs("div", { className: "wpb-profile-glance", children: [
                                _jsxs("div", { className: "wpb-profile-glance-item wpb-profile-level-glance", children: [sectionContent.level] }),
                                _jsxs(UiClickable, { type: "button", className: "wpb-profile-glance-item wpb-profile-achievement-glance", "aria-expanded": showAchievements, onClick: () => setShowAchievements(v => !v),
                                    "aria-label": `Achievements: ${earned.length} of ${ms.length}. ${showAchievements ? "Hide" : "Show"} all`, children: [
                                    _jsxs("span", { className: "mono wpb-profile-glance-value", children: [earned.length, _jsx("small", { children: ` / ${ms.length}` })] }),
                                    _jsx("span", { className: "wpb-profile-glance-label", children: next ? `Achievements \u00B7 next: ${next.label}` : "Achievements" })] })
                            ] }),
                            sectionContent.achievements
    ]});
}
export function AchievementDetailSheet({ m, onClose, sheetDragRef }) {
    if (!m) return null;
    const fmt = (v, target) =>
        target <= 5
            ? (Math.round(v * 100) / 100).toFixed(2).replace(/\.?0+$/, "") || "0"
            : v >= 1000
              ? `${Math.round(v / 1000)}k`
              : String(Math.round(v));
    return _jsx(UiSheet, { id: "achievement-detail", titleId: "profile-achievement-detail-title", title: m.label, kicker: m.cat, onClose, closeLabel: "Close",
        sheetDragRef, className: "wpb-profile-achievement-backdrop", panelClassName: "wpb-achievement-sheet", children: [
            _jsxs("div", { className: "wpb-profile-detail-head", children: [
                _jsx("div", { className: "wpb-achievement-icon", "data-earned": m.done ? "1" : "0", children: m.icon }),
                _jsx("p", { className: "wpb-profile-detail-description", children: m.desc })
            ] }),
            m.progress == null ? _jsx("p", {role:"status", children:"Evidence unavailable in verified history."}) : m.done
                    ? _jsxs("div", {
                          className: "wpb-achievement-earned",
                          children: [_jsx(Check, { size: 16, strokeWidth: 3 }), " Earned"]
                      })
                    : _jsxs("div", {
                          children: [
                              _jsxs("div", {
                                  className: "wpb-profile-detail-progress-head",
                                  children: [
                                      _jsx("span", {
                                          className: "wpb-profile-detail-progress-label",
                                          children: "Progress"
                                      }),
                                      _jsxs("span", {
                                          className: "mono wpb-profile-detail-progress-value",
                                          children: [fmt(m.value, m.target), " / ", fmt(m.target, m.target)]
                                      })
                                  ]
                              }),
                              _jsx("div", {
                                  className: "wpb-profile-detail-progress-track",
                                  role: "progressbar",
                                  "aria-label": `${m.label} progress`,
                                  "aria-valuemin": 0,
                                  "aria-valuemax": 100,
                                  "aria-valuenow": Math.round(m.progress * 100),
                                  children: _jsx("div", {
                                      className: "wpb-profile-progress-fill",
                                      style: { width: `${Math.round(m.progress * 100)}%` }
                                  })
                              })
                          ]
                      })
        ] });
}

