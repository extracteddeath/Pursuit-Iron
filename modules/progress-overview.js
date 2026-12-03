// B1091: Progress opens on an overview, as in the native design — the last week in one sentence,
// four weeks of consistency, the lift you train most, your latest records and a way into volume.
// Presentation only: every number comes from the same history, recap and lift trends the other
// Progress tabs use, so the overview and the detail tabs can never disagree.
import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';
import { useMemo } from 'react';
import { ChevronRight, Activity, Trophy } from 'lucide-react';
import { weeklyRecap, PART_LABEL } from './engine-api.js';
import { UiCard, UiListItem, UiAction, UiClickable, UiOverline, UiSectionTitle } from './ui-primitives.js';

const DAY_MS = 86400000;
const fmtVolume = v => v >= 100000 ? `${Math.round(v / 1000)}k` : v >= 10000 ? `${(v / 1000).toFixed(1)}k` : Math.round(v).toLocaleString();
const fmtHours = m => m >= 60 ? `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}` : `0:${String(Math.round(m)).padStart(2, '0')}`;
const shortDate = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const weekday = t => new Date(t).toLocaleDateString(undefined, { weekday: 'short' });
const round = n => Math.round(n);

/** Every session that beat all earlier sessions of the same lift (estimated 1RM), newest first. */
export function recentRecords(trends = [], limit = 3) {
    const out = [];
    for (const t of trends || []) {
        if (!t || !Array.isArray(t.sessions)) continue;
        let best = -Infinity;
        t.sessions.forEach((s, i) => {
            if (i > 0 && s.best > best + 0.01) out.push({ id: t.id, name: t.name, part: t.part, unit: t.unit, date: s.date, e1rm: s.best, top: s.top });
            best = Math.max(best, s.best);
        });
    }
    return out.sort((a, b) => b.date - a.date).slice(0, limit);
}

/** The lift trained most often, with its trend over the last eight weeks. */
export function featuredLift(trends = [], now = Date.now()) {
    const ranked = (trends || []).filter(t => t && t.sessionsCount >= 2).sort((a, b) => b.sessionsCount - a.sessionsCount || b.last.date - a.last.date);
    const t = ranked[0];
    if (!t) return null;
    const since = now - 56 * DAY_MS;
    const window = t.sessions.filter(s => s.date >= since);
    const base = window.length ? window[0] : t.sessions[0];
    const pts = t.sessions.slice(-12).map(s => s.best);
    return { id: t.id, name: t.name, unit: t.unit, value: t.last.best, delta: t.last.best - base.best, weeks: Math.max(1, Math.round((t.last.date - base.date) / (7 * DAY_MS))), pts };
}

function Sparkline({ pts }) {
    if (!pts || pts.length < 2) return null;
    const w = 300, h = 64, pad = 6;
    const lo = Math.min(...pts), hi = Math.max(...pts), span = hi - lo || 1;
    const xy = pts.map((v, i) => [pad + (i * (w - pad * 2)) / (pts.length - 1), h - pad - ((v - lo) / span) * (h - pad * 2)]);
    const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
    const [lx, ly] = xy[xy.length - 1];
    return _jsxs('svg', { className: 'wpb-overview-spark', viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'none', 'aria-hidden': true, children: [
        _jsx('path', { d, fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round', vectorEffect: 'non-scaling-stroke' }),
        _jsx('circle', { cx: lx, cy: ly, r: 4, fill: 'currentColor' })
    ] });
}

export function ProgressOverview({ history = [], unit = 'kg', trends = [], activity28 = [], streak = 0, onOpenTab }) {
    const recap = useMemo(() => weeklyRecap(history, unit), [history, unit]);
    const records = useMemo(() => recentRecords(trends, 3), [trends]);
    const lift = useMemo(() => featuredLift(trends), [trends]);
    const weekRecords = useMemo(() => recentRecords(trends, 99).filter(r => r.date >= Date.now() - 7 * DAY_MS).length, [trends]);
    const end = Date.now(), start = end - 6 * DAY_MS;
    const headline = recap.count
        ? `${recap.count} ${recap.count === 1 ? 'session' : 'sessions'}${weekRecords ? `. ${weekRecords} new ${weekRecords === 1 ? 'record' : 'records'}.` : '.'}`
        : 'No sessions in the last 7 days.';
    const trainedDays = activity28.filter(d => d.on).length;
    return _jsxs('div', { className: 'wpb-progress-overview', children: [
        _jsxs(UiCard, { className: 'wpb-overview-recap', 'aria-label': 'Last 7 days', children: [
            _jsx(UiOverline, { as: 'p', className: 'wpb-overview-kicker', children: `Last 7 days · ${shortDate(start)}–${shortDate(end)}` }),
            _jsx('h2', { className: 'wpb-overview-headline', children: headline }),
            _jsxs('dl', { className: 'wpb-overview-stats', children: [
                _jsxs('div', { children: [_jsx('dt', { children: `${unit} volume` }), _jsx('dd', { className: 'mono', children: fmtVolume(recap.vol || 0) })] }),
                _jsxs('div', { children: [_jsx('dt', { children: 'working sets' }), _jsx('dd', { className: 'mono', children: recap.sets || 0 })] }),
                _jsxs('div', { children: [_jsx('dt', { children: 'hours trained' }), _jsx('dd', { className: 'mono', children: fmtHours(recap.minutes || 0) })] })
            ] })
        ] }),
        activity28.length > 0 && _jsxs(UiCard, { className: 'wpb-overview-block', 'aria-label': 'Consistency, last 4 weeks', children: [
            _jsxs('div', { className: 'wpb-overview-head', children: [_jsx('h3', { children: 'Consistency · last 4 weeks' }), _jsx('span', { children: streak ? `${streak}-week streak` : `${trainedDays} days` })] }),
            _jsx('ol', { className: 'wpb-overview-heat', 'aria-label': `${trainedDays} training days in the last 28`, children: activity28.map((d, i) =>
                _jsx('li', { 'data-on': d.on ? 'true' : 'false', 'data-today': i === activity28.length - 1 ? 'true' : 'false', title: d.label, 'aria-label': `${d.label}: ${d.on ? 'trained' : 'rest'}` }, i)) })
        ] }),
        lift && _jsxs(UiClickable, { type: 'button', className: "wpb-overview-lift", onClick: () => onOpenTab?.('progress'), 'aria-label': `${lift.name}, estimated 1RM ${round(lift.value)} ${lift.unit}. Open lifts`, children: [
            _jsxs('span', { className: 'wpb-overview-head', children: [_jsx('span', { className: 'wpb-overview-lift-name', children: `${lift.name} · est. 1RM` }), _jsx('span', { className: 'wpb-overview-link', children: 'All lifts' })] }),
            _jsxs('span', { className: 'wpb-overview-lift-value', children: [_jsx('b', { className: 'mono', children: round(lift.value) }), ` ${lift.unit}`,
                Math.abs(lift.delta) >= 0.5 && _jsx('span', { className: 'wpb-overview-delta', 'data-up': lift.delta > 0 ? 'true' : 'false', children: ` · ${lift.delta > 0 ? '+' : '−'}${round(Math.abs(lift.delta))} ${lift.unit} in ${lift.weeks} ${lift.weeks === 1 ? 'week' : 'weeks'}` })] }),
            _jsx(Sparkline, { pts: lift.pts })
        ] }),
        records.length > 0 && _jsxs('section', { className: 'wpb-overview-records', 'aria-label': 'Recent records', children: [
            _jsxs('div', { className: 'wpb-overview-section-head', children: [_jsx(UiSectionTitle, { as: 'h3', children: 'Recent records' }),
                _jsx(UiAction, { variant: 'text', className: 'wpb-overview-link', onClick: () => onOpenTab?.('progress'), children: 'See all' })] }),
            _jsx(UiCard, { className: 'wpb-overview-list', children: records.map(r => _jsx(UiListItem, { key: `${r.id}:${r.date}`,
                leading: _jsx('span', { className: 'wpb-overview-pr', 'aria-hidden': true, children: 'PR' }),
                headline: r.name,
                supporting: `${weekday(r.date)} · ${r.top?.w ?? ''} ${r.unit}${r.top?.r != null ? ` × ${r.top.r}` : ''}`,
                trailing: _jsx('span', { className: 'mono wpb-overview-pr-value', children: `e1RM ${round(r.e1rm)}` }) })) })
        ] }),
        _jsx(UiCard, { className: 'wpb-overview-list', children: _jsx(UiListItem, { className: 'wpb-overview-volume', onClick: () => onOpenTab?.('volume'),
            leading: _jsx(Activity, { size: 18, 'aria-hidden': true }), headline: 'Volume vs targets',
            supporting: recap.topMuscle ? `Most trained this week: ${PART_LABEL[recap.topMuscle[0]] || recap.topMuscle[0]} · sets per muscle against MEV–MRV` : 'Sets per muscle against MEV–MRV',
            trailing: _jsx(ChevronRight, { size: 18, 'aria-hidden': true }) }) }),
        _jsx(UiCard, { className: 'wpb-overview-list', children: _jsx(UiListItem, { className: 'wpb-overview-strength', onClick: () => onOpenTab?.('strength'),
            leading: _jsx(Trophy, { size: 18, 'aria-hidden': true }), headline: 'Strength standards',
            supporting: 'Score, the 1,000 lb club and how you compare', trailing: _jsx(ChevronRight, { size: 18, 'aria-hidden': true }) }) })
    ] });
}
