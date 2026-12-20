// GENERATED demo logic from Progress.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { tab: 'ov', len: 'in' }; }
  _rv() {
    const ov = this.state.tab === 'ov';
    const line = (vals) => { const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1; return vals.map((v, i) => (2 + i * 68 / (vals.length - 1)).toFixed(1) + ',' + (25 - (v - lo) / span * 22).toFixed(1)).join(' '); };
    const tr = [
      ['Back Squat', '304', [283, 287, 292, 296, 300, 304], 'Progressing', 'up'],
      ['Bench Press', '232', [222, 225, 226, 229, 230, 232], 'Progressing', 'up'],
      ['Incline DB Press', '93', [93, 93, 92, 93, 93, 93], 'Plateau', 'flat'],
      ['Romanian Deadlift', '279', [266, 270, 273, 271, 276, 279], 'Mixed', 'mixed']
    ];
    const st = { up: ['var(--pc)', 'var(--opc)', 'var(--p)'], flat: ['var(--tc)', 'var(--otc)', 'var(--gold)'], mixed: ['var(--schh)', 'var(--osv)', 'var(--osv)'] };
    return {
      tabs: [['ov', 'Overview'], ['vol', 'Volume'], ['body', 'Body'], ['hi', 'History']].map(([k, t]) => ({ t, on: this.state.tab === k ? 'true' : 'false', bg: this.state.tab === k ? 'var(--s)' : 'transparent', pick: () => this.setState({ tab: k }) })),
      volTab: this.state.tab === 'vol', body: this.state.tab === 'body',
      weeksV: [[88, 90, 'W1'], [92, 94, 'W2'], [95, 96, 'W3'], [101, 104, 'W4'], [78, 104, 'W5'], [54, 56, 'D'], [90, 92, 'W1'], [93, 96, 'W2']].map((w, i) => ({ v: w[0], l: w[2], h: (w[0] / 110 * 72).toFixed(1) + '%', ph: (w[1] / w[0] * 100).toFixed(1) + '%', c: i === 4 ? 'var(--p)' : (w[2] === 'D' ? 'var(--schh)' : 'var(--pc)') })).slice(0, 5).concat([]),
      bwPts: [178.6, 178.9, 179.1, 178.8, 179.4, 179.6, 179.5, 180.0].map((v, i) => (4 + i * 45).toFixed(0) + ',' + (64 - (v - 178.4) / 1.8 * 58).toFixed(1)).join(' '),
      lenU: ['in', 'cm'].map(t => ({ t, on: this.state.len === t ? 'true' : 'false', bg: this.state.len === t ? 'var(--s)' : 'transparent', pick: () => this.setState({ len: t }) })),
      meas: [['Arms', 15.5, 0.25], ['Chest', 42, 0.5], ['Waist', 32.5, -0.25], ['Thighs', 24.5, 0.5], ['Calves', 15, 0]].map((m, i) => { const cm = this.state.len === 'cm', f = (x) => cm ? (Math.round(x * 2.54 * 10) / 10) : x;
        return { n: m[0], v: f(m[1]) + ' ' + this.state.len, dl: m[2] === 0 ? '—' : (m[2] > 0 ? '+' : '−') + f(Math.abs(m[2])), dc: m[2] > 0 ? 'var(--p)' : 'var(--osv)', line: i ? '1px solid var(--schh)' : '0' }; }),
      ov, hi: this.state.tab === 'hi', ovS: ov ? 'true' : 'false', hiS: ov ? 'false' : 'true',
      ovBg: ov ? 'var(--s)' : 'transparent', hiBg: ov ? 'transparent' : 'var(--s)',
      showOv: () => this.setState({ tab: 'ov' }), showHi: () => this.setState({ tab: 'hi' }),
      prs: [
        { n: 'Back Squat', when: 'Fri', tags: ['e1RM 304', '240 × 8 reps at load', 'Set workload 1,920'] },
        { n: 'Bench Press', when: 'Thu', tags: ['Heaviest 215', 'Session workload 7,740'] },
        { n: 'Chest-Supported Row', when: 'Tue', tags: ['Reps at 90 lb: 12'] }
      ],
      trends: tr.map((t, i) => ({ n: t[0], e: t[1], pts: line(t[2]), s: t[3], bg: st[t[4]][0], fg: st[t[4]][1], c: st[t[4]][2], line: i ? '1px solid var(--schh)' : '0' })),
      vol: [['Chest', 12, 4], ['Back', 14, 3], ['Quads', 12, 2], ['Side delts', 12, 0], ['Front delts', 0, 9]].map(v => ({ m: v[0], d: (v[1] / 24 * 100) + '%', c: (v[2] / 24 * 100) + '%', t: v[1] + v[2] })),
      hist: [
        { wd: 'Fri', d: 11, n: 'Full Body A', s: '5 lifts · 17 sets · 52 min', pr: '1 PR' },
        { wd: 'Thu', d: 10, n: 'Full Body C', s: '5 lifts · 18 sets · 57 min', pr: '1 PR' },
        { wd: 'Tue', d: 8, n: 'Full Body B', s: '6 lifts · 19 sets · 61 min', pr: '' },
        { wd: 'Mon', d: 7, n: 'Full Body A', s: '5 lifts · 17 sets · 55 min', pr: '' },
        { wd: 'Sat', d: 5, n: 'Full Body B', s: '6 lifts · 19 sets · 59 min', pr: '1 PR' }
      ]
    };
  }
  renderVals() { return { ...this._rv(), timeOn: true, timeRows: [['Upper', '51 → 63 min', '+12', 'var(--err)'], ['Lower', '48 → 50 min', '+2', 'var(--osv)'], ['Full Body', '60 → 58 min', '−2', 'var(--osv)']].map(([d, v, diff, fg]) => ({ d, v, diff, fg })), timeNote: 'Average of your last 4 of each, from first set to finish. On a busy day, pick a shorter session in the start review.', deadOn: !!(this.state && this.state.deadMsg), deadMsg: (this.state && this.state.deadMsg) || '', deadHide: () => this.setState({ deadMsg: '' }), dead0: () => this.setState({ deadMsg: "Log bodyweight: today's value, or fill from Health Connect if connected." }),  theme: this.props.dark ? 'dk' : 'lt' }; }
}
