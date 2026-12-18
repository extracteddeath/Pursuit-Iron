import {m3eColorRoles,m3eLayoutTokens} from './m3e-foundation.js';

/* ============================== DESIGN TOKENS ============================== */
// Full per-theme palettes (ported from the Pursuit running app — tinted, cohesive).
// Each theme defines its own background/surface/text tints, not just an accent swap.
/* accentInk exists because the accent is asked to do two contradictory jobs.
 *
 * As a FILL it sits under a label, so it wants to be dark enough for near-white text to read on it.
 * As INK — a link, an active tab, a chip, an icon — it sits ON a dark surface, so it wants to be light
 * enough to read against near-black. One colour cannot be both, and Patrol is where that finally bit:
 * its duty blue (#2563EB) is a great button (4.81 against its label) and poor text (3.84 on bg, 3.51 on
 * a card — WCAG AA wants 4.5). Lightening the accent outright would have fixed the text and broken the
 * button, and thrown away the police-blue identity the theme exists for.
 *
 * So the fill stays, and ink gets its own token. Themes whose accent already reads fine as text simply
 * don't set accentInk and inherit the accent, which is every theme but Patrol today.
 */
// Text color for a solid warn/danger fill, computed from the fill's luminance so it stays readable
// on every theme: bright dark-theme ambers get near-black ink, dark light-theme ambers get white.
const _fillLum = (h) => { const x = h.replace("#", ""); const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(parseInt(x.slice(0, 2), 16)) + 0.7152 * f(parseInt(x.slice(2, 4), 16)) + 0.0722 * f(parseInt(x.slice(4, 6), 16)); };
const _onFill = (h) => {
    const L = _fillLum(h);
    const rW = 1.05 / (L + 0.05), rK = (L + 0.05) / (_fillLum("#1A1508") + 0.05);
    return rK >= rW ? "#1A1508" : "#FFFFFF";
};
/* ---- Ink derivation: every colour used as TEXT is pulled to a contrast floor ----
 *
 * The palettes above were tuned by eye, and eye-tuning consistently overshoots how dim a
 * secondary label can be. Measured against WCAG AA (4.5:1 for text under ~19px, which is all
 * of this app's labels), `faint` failed in ALL FOURTEEN themes — 2.67 in Clay, 3.29 in Lime —
 * and it is the text colour on 258 call sites. `muted` failed in the light themes, and light-theme
 * `warn` was worse still (Clay 2.51 on the tinted background), which matters because warn is the
 * colour that says "over MRV" and "Deload".
 *
 * The fix is derivation, not re-picking hexes by hand: keep the designer's hue and saturation and
 * move only lightness — toward white on dark themes, toward black on light ones — by binary search,
 * stopping at the first value that clears the floor against the WORST surface the ink can land on
 * (bg, bgTint, surface, surface2, plus the translucent dim-chip blends over each). Minimal move, so
 * a colour that already passes is returned untouched — every dark theme's accent and danger are
 * unchanged, and this is why the palettes above still read as the same themes.
 *
 * Two floors, not one, because a single floor would collapse the hierarchy: `faint` and `muted`
 * would both land on 4.5 and become the same colour. faint targets 4.5 (the AA floor) and muted
 * targets 6.0, which keeps three distinguishable ink levels under text's ~14.
 *
 * warn and danger are derived as inks even though they are also fills, rather than splitting into
 * warnInk/warnFill: their fill-side text token is computed FROM the fill by _onFill, so darkening
 * the fill re-derives its own label colour and stays legible by construction — and darkening a
 * border only improves its 3:1. That keeps this to one function instead of ~140 call-site edits.
 */
const _hx2rgb = (h) => { const x = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); };
const _alphaOf = (h) => { const x = h.replace("#", ""); return x.length === 8 ? parseInt(x.slice(6, 8), 16) / 255 : 1; };
const _rgbLum = (r) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r[0]) + 0.7152 * f(r[1]) + 0.0722 * f(r[2]); };
const _ratio = (a, b) => { const A = _rgbLum(a), B = _rgbLum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
const _blend = (fg, bgRgb) => { const a = _alphaOf(fg), f = _hx2rgb(fg); return f.map((c, i) => Math.round(c * a + bgRgb[i] * (1 - a))); };
const _rgb2hsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0, s = 0; if (d) {
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? ((b - r) / d + 2) : ((r - g) / d + 4);
    h /= 6;
} return [h, s, l]; };
const _hsl2rgb = ([h, s, l]) => { if (!s) {
    const v = Math.round(l * 255);
    return [v, v, v];
} const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p2 = 2 * l - q; const f = (t) => { t = (t + 1) % 1; if (t < 1 / 6)
    return p2 + (q - p2) * 6 * t; if (t < 0.5)
    return q; if (t < 2 / 3)
    return p2 + (q - p2) * (2 / 3 - t) * 6; return p2; }; return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map((v) => Math.round(v * 255)); };
const _rgb2hx = (r) => "#" + r.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
const _worst = (rgb, bgs) => bgs.reduce((m, b) => Math.min(m, _ratio(rgb, b)), Infinity);
// Pull `base` along its own lightness axis until it clears `target` against every surface in `bgs`.
const _ink = (base, bgs, target) => {
    const rgb = _hx2rgb(base);
    if (!rgb.every(Number.isFinite) || !bgs.length)
        return base;
    if (_worst(rgb, bgs) >= target)
        return base; // already legible — leave the designer's colour alone
    const lightest = bgs.reduce((a, b) => (_rgbLum(a) > _rgbLum(b) ? a : b));
    const lift = _rgbLum(lightest) < 0.5; // dark surfaces → lighten the ink, light surfaces → darken it
    const [h, s, l0] = _rgb2hsl(rgb);
    let lo = lift ? l0 : 0, hi = lift ? 1 : l0;
    for (let i = 0; i < 24; i++) {
        const m = (lo + hi) / 2, ok = _worst(_hsl2rgb([h, s, m]), bgs) >= target;
        if (lift) {
            if (ok)
                hi = m;
            else
                lo = m;
        }
        else if (ok)
            lo = m;
        else
            hi = m;
    }
    const out = _hsl2rgb([h, s, lift ? hi : lo]);
    return _worst(out, bgs) >= target ? _rgb2hx(out) : (lift ? "#FFFFFF" : "#000000"); // pure black/white if the hue can't get there
};
const INK_AA = 4.5; // WCAG AA, normal text
const INK_SECONDARY = 6.0; // muted sits above the floor so faint stays visibly dimmer than it
const featureFor = p => {
    const [h, sat] = _rgb2hsl(_hx2rgb(p.accent));
    let lo = 0, hi = .6;
    for (let i = 0; i < 24; i++) {
        const m = (lo + hi) / 2;
        if (_rgbLum(_hsl2rgb([h, Math.min(sat, .55), m])) > .025) hi = m; else lo = m;
    }
    return _rgb2hx(_hsl2rgb([h, Math.min(sat, .55), lo]));
};
const TOK = (p) => {
    const feature = featureFor(p);
    const surf = [p.bg, p.bgTint, p.surface, p.surface2, ...(_rgbLum(_hx2rgb(p.bg)) < .1 ? [feature] : [])].map(_hx2rgb);
    const onDim = (dim) => surf.concat(surf.map((s) => _blend(dim, s))); // chips: ink over a translucent tint over a surface
    const accentDim = p.accent + "22", dangerDim = p.danger + "1E", warnDim = p.warm + "1E";
    const warn = _ink(p.warm, onDim(warnDim), INK_AA);
    const danger = _ink(p.danger, onDim(dangerDim), INK_AA);
    /* The M3 container roles app.css mixes from this palette (--pi-m3e-surface-container-*, primary
       container): light themes tint the background with 5-23% accent, dark ones with 3-10% text or
       accent. Secondary text and accent ink sit on them too, so they clear AA there as well. */
    const bgRgb = _hx2rgb(p.bg), light = _rgbLum(bgRgb) >= .5;
    const containers = (light ? ["0D", "17", "24", "3B", "45"].map(a => p.accent + a) : ["08", "0D", "14"].map(a => p.cream + a).concat(p.accent + "1A", p.accent + "38")).map(c => _blend(c, bgRgb));
    const ON_CONTAINER = INK_AA + .1; // CSS color-mix rounds differently from _blend; keep a hair of margin
    return {
        feature, bg: p.bg, bg2: p.bgTint, card: p.surface, cardHi: p.surface2,
        border: p.border, borderSoft: p.borderSoft,
        text: p.cream, muted: _ink(_ink(p.muted, surf, INK_SECONDARY), containers, ON_CONTAINER), faint: _ink(_ink(p.mutedSoft, surf, INK_AA), containers, ON_CONTAINER),
        accent: p.accent, accentInk: _ink(_ink(p.accentInk || p.accent, onDim(accentDim), INK_AA), containers, ON_CONTAINER), accentDim, accentText: p.onAccent,
        danger, dangerDim, dangerText: _onFill(danger),
        warn, warnDim, warnText: _onFill(warn)
    };
};
const THEMES = {
    lime: { name: "Lime", base: "dark", accent: "#D4FF3D", paletteSource: ({ bg: "#0A0908", bgTint: "#0F0D10", surface: "#15131A", surface2: "#1E1A25", border: "rgba(255,255,255,0.08)", borderSoft: "rgba(255,255,255,0.05)", cream: "#F2EEE4", muted: "#A29EA8", mutedSoft: "#6F6B76", accent: "#D4FF3D", onAccent: "#0A0908", warm: "#E4BC5D", danger: "#FF5D6C" }) },
    ember: { name: "Ember", base: "dark", accent: "#FF8A3D", paletteSource: ({ bg: "#120907", bgTint: "#17100C", surface: "#1E1511", surface2: "#2A1D17", border: "rgba(255,200,150,0.09)", borderSoft: "rgba(255,200,150,0.04)", cream: "#F5EDE2", muted: "#A3968A", mutedSoft: "#786D64", accent: "#FF8A3D", onAccent: "#120907", warm: "#F5B85D", danger: "#FF5D6C" }) },
    ice: { name: "Ice", base: "dark", accent: "#5DD4E4", paletteSource: ({ bg: "#090D12", bgTint: "#0D1219", surface: "#131A22", surface2: "#1B2430", border: "rgba(160,200,255,0.09)", borderSoft: "rgba(160,200,255,0.04)", cream: "#E8EDF2", muted: "#8A94A0", mutedSoft: "#68717C", accent: "#5DD4E4", onAccent: "#090D12", warm: "#E4C25D", danger: "#FF5D8A" }) },
    rose: { name: "Rose", base: "dark", accent: "#FF6B8A", paletteSource: ({ bg: "#12091A", bgTint: "#170C20", surface: "#1D1227", surface2: "#281A35", border: "rgba(255,180,220,0.09)", borderSoft: "rgba(255,180,220,0.04)", cream: "#F0E8EE", muted: "#A0939E", mutedSoft: "#756B73", accent: "#FF6B8A", onAccent: "#12091A", warm: "#E4A55D", danger: "#FF5D6C" }) },
    forest: { name: "Forest", base: "dark", accent: "#A8DC5D", paletteSource: ({ bg: "#080C0A", bgTint: "#0C120F", surface: "#121A15", surface2: "#1A2620", border: "rgba(180,220,180,0.09)", borderSoft: "rgba(180,220,180,0.04)", cream: "#E8EFE6", muted: "#8A948A", mutedSoft: "#68726E", accent: "#A8DC5D", onAccent: "#080C0A", warm: "#D4B85D", danger: "#E4615D" }) },
    light: { name: "Mint", base: "light", accent: "#238070", paletteSource: ({ bg: "#F4F3F0", bgTint: "#EDECEA", surface: "#FFFFFF", surface2: "#F8F7F5", border: "rgba(20,20,18,0.10)", borderSoft: "rgba(20,20,18,0.05)", cream: "#1A1A18", muted: "#6B6A66", mutedSoft: "#8C8B88", accent: "#238070", onAccent: "#FFFFFF", warm: "#B87A2E", danger: "#CC3F3F" }) },
    clay: { name: "Clay", base: "light", accent: "#BE573A", paletteSource: ({ bg: "#F2EDE1", bgTint: "#ECE5D4", surface: "#FFFFFF", surface2: "#FAF5EB", border: "rgba(26,21,16,0.10)", borderSoft: "rgba(26,21,16,0.05)", cream: "#1A1510", muted: "#78685A", mutedSoft: "#998A79", accent: "#BE573A", onAccent: "#FFFFFF", warm: "#B88936", danger: "#C4413D" }) },
    graphite: { name: "Graphite", base: "dark", accent: "#D8D8DC", paletteSource: ({ bg: "#0B0B0C", bgTint: "#101012", surface: "#161618", surface2: "#1F1F22", border: "rgba(255,255,255,0.09)", borderSoft: "rgba(255,255,255,0.05)", cream: "#F0F0F1", muted: "#A0A0A6", mutedSoft: "#6C6C72", accent: "#D8D8DC", onAccent: "#0B0B0C", warm: "#D8C08A", danger: "#FF5D6C" }) },
    amethyst: { name: "Amethyst", base: "dark", accent: "#B388FF", paletteSource: ({ bg: "#0C0913", bgTint: "#110D1A", surface: "#181221", surface2: "#231A30", border: "rgba(200,180,255,0.10)", borderSoft: "rgba(200,180,255,0.05)", cream: "#ECE6F2", muted: "#9D93AB", mutedSoft: "#6F687C", accent: "#B388FF", onAccent: "#0C0913", warm: "#E4C25D", danger: "#FF5D8A" }) },
    stone: { name: "Stone", base: "light", accent: "#3F3F46", paletteSource: ({ bg: "#EFEFEF", bgTint: "#E7E7E7", surface: "#FFFFFF", surface2: "#F6F6F6", border: "rgba(20,20,20,0.11)", borderSoft: "rgba(20,20,20,0.05)", cream: "#1B1B1D", muted: "#6A6A6E", mutedSoft: "#8D8D90", accent: "#3F3F46", onAccent: "#FFFFFF", warm: "#A87E3C", danger: "#C43F3F" }) },
    // Patrol — a tactical, law-enforcement-styled theme: near-black slate surfaces with a cool blue
    // undertone and a duty-blue accent (the authoritative "police blue"). Built to sit alongside the
    // Pursuit family's tactical identity. Amber warnings read like dash/duty indicators.
    patrol: { name: "Patrol", base: "dark", accent: "#2563EB", paletteSource: ({ bg: "#070A0F", bgTint: "#0B0F16", surface: "#11161F", surface2: "#19202C", border: "rgba(140,170,220,0.11)", borderSoft: "rgba(140,170,220,0.05)", cream: "#E6EBF2", muted: "#8C97A8", mutedSoft: "#646D7B", accent: "#2563EB", accentInk: "#4D8DF7", onAccent: "#F4F7FC", warm: "#F0B429", danger: "#EF4444" }) },
    slate: { name: "Slate", base: "light", accent: "#2563EB", paletteSource: ({ bg: "#F0F2F6", bgTint: "#E7EBF1", surface: "#FFFFFF", surface2: "#F6F8FB", border: "rgba(20,30,50,0.11)", borderSoft: "rgba(20,30,50,0.05)", cream: "#15191F", muted: "#5B6470", mutedSoft: "#878F9A", accent: "#2563EB", onAccent: "#FFFFFF", warm: "#9A6B1E", danger: "#C43F3F" }) },
    lilac: { name: "Lilac", base: "light", accent: "#7C4DD4", paletteSource: ({ bg: "#F4F1F8", bgTint: "#ECE6F3", surface: "#FFFFFF", surface2: "#F8F5FC", border: "rgba(40,25,60,0.10)", borderSoft: "rgba(40,25,60,0.05)", cream: "#1C1726", muted: "#6B6178", mutedSoft: "#938A9E", accent: "#7C4DD4", onAccent: "#FFFFFF", warm: "#9A6B1E", danger: "#C43F5A" }) },
    /* Four added later. Hue was the constraint, not taste: the existing fourteen already cover
       yellow-green, orange, cyan, pink, purple, blue, terracotta and neutral grey, so a new theme that
       is merely a shade of one of those is a longer list with nothing more to choose from. These take
       the gaps — true green, gold, muted sage and ochre.

       `onAccent` is the one token TOK does not fix for you. Every text colour goes through _ink, which
       drags it along its own lightness axis until it clears AA against the surfaces it sits on, so a
       careless `muted` self-corrects. `accentText` is passed straight through to sit on the accent
       FILL, where nothing measures it — a dark label on a dark accent stays exactly as dark as it was
       written. Each of these was measured against its accent before being added, and gate check 91 now
       holds every shipped palette to it. */
    emerald: { name: "Emerald", base: "dark", accent: "#34D399", paletteSource: ({ bg: "#05100B", bgTint: "#081511", surface: "#0D1C16", surface2: "#14281F", border: "rgba(160,230,200,0.09)", borderSoft: "rgba(160,230,200,0.05)", cream: "#E8F2EC", muted: "#93A79C", mutedSoft: "#63756B", accent: "#34D399", onAccent: "#04120C", warm: "#E4BC5D", danger: "#FF5D6C" }) },
    gold: { name: "Gold", base: "dark", accent: "#F5C542", paletteSource: ({ bg: "#100D07", bgTint: "#15110A", surface: "#1C1710", surface2: "#272016", border: "rgba(255,225,160,0.09)", borderSoft: "rgba(255,225,160,0.05)", cream: "#F3EDE0", muted: "#A9A08C", mutedSoft: "#726B5C", accent: "#F5C542", onAccent: "#14100A", warm: "#E58F4E", danger: "#FF5D6C" }) },
    sage: { name: "Sage", base: "light", accent: "#2F6B4F", paletteSource: ({ bg: "#F1F4F0", bgTint: "#E8EDE6", surface: "#FFFFFF", surface2: "#F7FAF6", border: "rgba(20,35,25,0.10)", borderSoft: "rgba(20,35,25,0.05)", cream: "#16201A", muted: "#5C6B62", mutedSoft: "#84918A", accent: "#2F6B4F", onAccent: "#FFFFFF", warm: "#A8761C", danger: "#C0303F" }) },
    ochre: { name: "Ochre", base: "light", accent: "#9A5B10", paletteSource: ({ bg: "#F7F2E8", bgTint: "#F0E9DA", surface: "#FFFFFF", surface2: "#FBF7EF", border: "rgba(45,32,12,0.10)", borderSoft: "rgba(45,32,12,0.05)", cream: "#201A10", muted: "#6E6048", mutedSoft: "#93856D", accent: "#9A5B10", onAccent: "#FFFFFF", warm: "#7A6A12", danger: "#B93A32" }) },
    rosewater: { name: "Rosewater", base: "light", accent: "#C43B63", paletteSource: ({ bg: "#F8F0F1", bgTint: "#F2E6E9", surface: "#FFFFFF", surface2: "#FCF5F6", border: "rgba(50,20,28,0.10)", borderSoft: "rgba(50,20,28,0.05)", cream: "#241519", muted: "#7A6469", mutedSoft: "#9C868D", accent: "#C43B63", onAccent: "#FFFFFF", warm: "#B07A2E", danger: "#C43F3F" }) },
    ocean: { name: "Ocean", base: "light", accent: "#0A6F8E", paletteSource: ({ bg: "#EEF6F8", bgTint: "#E3EFF2", surface: "#FFFFFF", surface2: "#F6FBFC", border: "rgba(15,45,55,0.10)", borderSoft: "rgba(15,45,55,0.05)", cream: "#142126", muted: "#53666C", mutedSoft: "#7C8D92", accent: "#0A6F8E", onAccent: "#FFFFFF", warm: "#A66A1F", danger: "#BE3F50" }) },
    citrus: { name: "Citrus", base: "light", accent: "#748600", paletteSource: ({ bg: "#F7F9EC", bgTint: "#EEF2DD", surface: "#FFFFFF", surface2: "#FBFCEF", border: "rgba(40,48,12,0.10)", borderSoft: "rgba(40,48,12,0.05)", cream: "#1D2112", muted: "#646B4E", mutedSoft: "#8A9074", accent: "#748600", onAccent: "#0A0D00", warm: "#9B6D18", danger: "#BB3F3B" }) }
};
// Derived palettes are computed on first read. TOK pulls each ink along its lightness axis with
// binary searches against every surface; doing that for all 20 themes at module load cost ~60 ms of
// a 4x-throttled startup, when only the saved theme (and Lime, the seed) are ever used before the
// theme picker opens.
for (const theme of Object.values(THEMES)) {
    const source = theme.paletteSource;
    let palette = null;
    delete theme.paletteSource;
    Object.defineProperty(theme, "palette", { enumerable: true, get: () => palette || (palette = TOK(source)) });
}

export {THEMES,_hx2rgb,_blend,_worst,_ink,INK_AA};
export const DEFAULT_REWRITE_THEME='graphite';
const known=id=>typeof id==='string'&&Object.hasOwn(THEMES,id);
// The prepaint cache is a presentation preference only, never a training
// store or a migration authority. Existing caches without an id are
// recognized by exact palette identity, not by reading legacy training.
export function readPresentationTheme(storage){
    try{
        const cached=JSON.parse((storage??globalThis.localStorage).getItem('wpb:boot-theme')??'null');
        if(known(cached?.id))return cached.id;
        const match=Object.entries(THEMES).find(([,t])=>t.base===cached?.base&&t.accent===cached?.accent&&t.palette.bg===cached?.bg);
        return match?.[0]??DEFAULT_REWRITE_THEME;
    }catch{return DEFAULT_REWRITE_THEME;}
}
export function applyPresentationTheme(id,{storage,document:doc=globalThis.document}={}){
    const selected=known(id)?id:DEFAULT_REWRITE_THEME,activeTheme=THEMES[selected],C=activeTheme.palette;
    let persisted=false;
    try{
        if(doc){
            let m=doc.querySelector('meta[name="theme-color"]');
            if(!m){m=doc.createElement('meta');m.setAttribute('name','theme-color');doc.head.appendChild(m);}
            m.setAttribute('content',C.bg);
            const style=doc.documentElement.style;
            style.colorScheme=activeTheme.base;
            style.setProperty('--wpb-focus',C.accentInk||C.accent);
            style.setProperty('--wpb-focus-bg',C.bg);
            const paletteRoles={
                bg:C.bg,'bg-tint':C.bg2,card:C.card,'card-high':C.cardHi,'card-hi':C.cardHi,
                text:C.text,muted:C.muted,faint:C.faint,'border-soft':C.borderSoft,
                accent:C.accent,'on-accent':C.accentText,'accent-text':C.accentText,'accent-ink':C.accentInk,
                'accent-dim':C.accentDim,'accent-edge':C.accent+'55','accent-faint':C.accent+'66',
                border:C.border,warning:C.warn,'warning-dim':C.warnDim,
                'warning-note':(C.warn||'#e0a31e')+'14','warning-edge':(C.warn||'#e0a31e')+'44',
                danger:C.danger,'on-danger':C.dangerText,'danger-dim':C.dangerDim,'danger-edge':C.danger+'28',feature:C.feature
            };
            for(const [role,value] of Object.entries(paletteRoles))style.setProperty('--wpb-theme-'+role,value);
            // One palette and preference owner. New design roles are projected, not stored.
            // No existing screen consumes the new roles until the redesigned shell is integrated.
            for(const [role,value] of Object.entries(m3eColorRoles(C,activeTheme.base)))style.setProperty('--pi-m3-'+role,value);
            for(const [role,value] of Object.entries(m3eLayoutTokens()))style.setProperty('--pi-m3-'+role,value);
            for(const [role,value] of Object.entries({bg:C.bg,fg:C.text,muted:C.muted,accent:C.accent,'on-accent':C.accentText}))
                style.setProperty('--boot-'+role,value);
        }
        (storage??globalThis.localStorage).setItem('wpb:boot-theme',JSON.stringify({id:selected,base:activeTheme.base,bg:C.bg,text:C.text,muted:C.muted,accent:C.accent,onAccent:C.accentText}));
        persisted=true;
    }catch{}
    return {id:selected,persisted};
}
