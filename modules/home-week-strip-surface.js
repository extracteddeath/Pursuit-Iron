// Canonical original Home week strip presentation. No engine or history-store imports.
import {jsx as _jsx,jsxs as _jsxs} from 'react/jsx-runtime';
import {Check,Flame,ChevronRight} from 'lucide-react';
import {UiCard,UiAction} from './ui-primitives.js';
export function HomeWeekStripSurface({strip,planned,weekLabel,blockLabel='',onOpenPlan=null,flexible=false,coverageLabel=null}) {
    const segments = Math.min(planned, 7);
    const title = [weekLabel, blockLabel ? `${blockLabel} block` : ''].filter(Boolean).join(' \u00B7 ');
    const streakLine = strip.streak === 0
        ? 'Log a workout this week to start a streak'
        : strip.atRisk
            ? `${strip.streak}-week streak · train this week to keep it`
            : `${strip.streak}-week streak · one a week keeps it`;
    return _jsxs(UiCard, { className: 'wpb-home-strip', 'aria-label': 'This week', 'data-home-week-strip': true, children: [
        (title || onOpenPlan) && _jsxs('div', { className: 'wpb-home-strip-head', children: [
            _jsx('div', { className: 'wpb-home-strip-title', children: title }),
            onOpenPlan && _jsxs(UiAction, { variant: 'text', className: 'wpb-home-strip-plan', onClick: onOpenPlan, 'aria-label': 'Open this week in Plan', children: ['Plan', _jsx(ChevronRight, { size: 16, 'aria-hidden': true })] })
        ] }),
        segments > 0 && _jsx('div', { className: 'wpb-home-strip-segments', role: 'img', 'aria-label': `${Math.min(strip.trainedThisWeek, segments)} of ${segments} sessions this week`,
            children: Array.from({ length: segments }, (_, i) => _jsx('span', { 'data-done': i < strip.trainedThisWeek ? 'true' : 'false' }, i)) }),
        _jsx('ol', { className: 'wpb-home-strip-days', children: strip.days.map(d => _jsxs('li', {
            className: 'wpb-home-strip-day', 'data-trained': d.trained ? 'true' : 'false', 'data-today': d.today ? 'true' : 'false',
            'data-scheduled': d.scheduled ? 'true' : 'false', 'data-future': d.future ? 'true' : 'false',
            'aria-label': `${d.name}${d.today ? ', today' : ''}: ${d.trained ? 'trained' : d.scheduled ? (d.future || d.today ? 'scheduled' : 'scheduled, not logged') : flexible ? 'not date scheduled' : 'rest'}`,
            children: [
                _jsx('span', { className: 'wpb-home-strip-weekday', 'aria-hidden': true, children: d.label }),
                _jsx('span', { className: 'wpb-home-strip-date', 'aria-hidden': true, children: d.trained ? _jsx(Check, { size: 18, strokeWidth: 3 }) : d.date }),
                _jsx('span', { className: 'wpb-home-strip-mark', 'aria-hidden': true })
            ] }, d.t)) }),
        _jsxs('p', { className: 'wpb-home-strip-streak', 'data-at-risk': strip.atRisk ? 'true' : 'false', children: [
            _jsx(Flame, { size: 16, 'aria-hidden': true }), _jsx('span', { children: streakLine })
        ] })
        , coverageLabel && _jsx('p',{className:'wpb-type-caption-faint',children:coverageLabel})
    ] });
}

