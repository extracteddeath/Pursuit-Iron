// GENERATED demo logic from ProgressTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { tab: 'ov', len: 'in' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const line = (vals) => { const lo = Math.min(...vals), hi = Math.max(...vals), sp = hi - lo || 1; return vals.map((v, i) => (3 + i * 114 / (vals.length - 1)).toFixed(1) + ',' + (29 - (v - lo) / sp * 26).toFixed(1)).join(' '); };
    const st = { up: ['var(--pc)', 'var(--opc)', 'var(--p)'], flat: ['var(--tc)', 'var(--otc)', 'var(--gold)'], mixed: ['var(--schh)', 'var(--osv)', 'var(--osv)'] };
    return {
      tabs: [['ov', 'Overview'], ['vol', 'Volume'], ['body', 'Body'], ['hi', 'History']].map(([k, t]) => ({ t, on: S.tab === k ? 'true' : 'false', bg: S.tab === k ? 'var(--s)' : 'transparent', pick: () => set({ tab: k }) })),
      ov: S.tab === 'ov', hi: S.tab === 'hi', vol: S.tab === 'vol', body: S.tab === 'body',
      musc: [['Chest', 12, 4, 8], ['Back', 14, 3, 8], ['Quads', 12, 2, 8], ['Hamstrings', 9, 2, 6], ['Glutes', 6, 6, 4], ['Side delts', 12, 0, 8], ['Rear delts', 6, 4, 6], ['Front delts', 0, 9, 0], ['Biceps', 6, 5, 6], ['Forearms', 6, 3, 4]].map(r => ({ n: r[0], d: (r[1] / 24 * 100) + '%', c: (r[2] / 24 * 100) + '%', mev: (r[3] / 24 * 100) + '%', t: r[1] + (r[2] ? ' +' + r[2] : '') })),
      bwPts: [178.6, 178.9, 179.1, 178.8, 179.4, 179.6, 179.5, 180.0].map((v, i) => (6 + i * 78).toFixed(0) + ',' + (130 - (v - 178.4) / 1.8 * 118).toFixed(1)).join(' '),
      lenU: ['in', 'cm'].map(t => ({ t, on: S.len === t ? 'true' : 'false', bg: S.len === t ? 'var(--s)' : 'transparent', pick: () => set({ len: t }) })),
      meas: [['Arms', 15.5, 0.25], ['Chest', 42, 0.5], ['Waist', 32.5, -0.25], ['Thighs', 24.5, 0.5], ['Calves', 15, 0]].map(m => { const cm = S.len === 'cm', f = (x) => cm ? Math.round(x * 2.54 * 10) / 10 : x;
        return { n: m[0], v: f(m[1]) + ' ' + S.len, dl: m[2] === 0 ? '—' : (m[2] > 0 ? '+' : '−') + f(Math.abs(m[2])), dc: m[2] > 0 ? 'var(--p)' : 'var(--osv)' }; }),
      prs: [{ n: 'Back Squat', when: 'Fri', tags: ['e1RM 304', '240 × 8 reps at load', 'Set workload 1,920'] }, { n: 'Bench Press', when: 'Thu', tags: ['Heaviest 215', 'Session workload 7,740'] }, { n: 'Chest-Supported Row', when: 'Tue', tags: ['Reps at 90 lb: 12'] }],
      trends: [['Back Squat', '304', [283, 287, 292, 296, 300, 304], 'Progressing', 'up'], ['Bench Press', '232', [222, 225, 226, 229, 230, 232], 'Progressing', 'up'], ['Deadlift', '474', [455, 460, 462, 468, 470, 474], 'Progressing', 'up'], ['Incline DB Press', '93', [93, 93, 92, 93, 93, 93], 'Plateau', 'flat'], ['Romanian Deadlift', '279', [266, 270, 273, 271, 276, 279], 'Mixed', 'mixed']]
        .map(t => ({ n: t[0], e: t[1], pts: line(t[2]), s: t[3], bg: st[t[4]][0], fg: st[t[4]][1], c: st[t[4]][2] })),
      weeksV: [[88, 90, 'W1'], [92, 94, 'W2'], [95, 96, 'W3'], [101, 104, 'W4'], [78, 104, 'W5']].map((w, i) => ({ v: w[0], l: w[2], h: (w[0] / 110 * 72).toFixed(1) + '%', ph: (w[1] / w[0] * 100).toFixed(1) + '%', c: i === 4 ? 'var(--p)' : 'var(--pc)' })),
      hist: [['Fri', 11, 'Full Body A', '5 lifts · 17 sets · 52 min', '1 PR'], ['Thu', 10, 'Full Body C', '5 lifts · 18 sets · 57 min', '1 PR'], ['Tue', 8, 'Full Body B', '6 lifts · 19 sets · 61 min', ''], ['Mon', 7, 'Full Body A', '5 lifts · 17 sets · 55 min', ''], ['Sat', 5, 'Full Body B', '6 lifts · 19 sets · 59 min', '1 PR'], ['Fri', 4, 'Full Body A', '5 lifts · 17 sets · 53 min', '']].map(h => ({ wd: h[0], d: h[1], n: h[2], s: h[3], pr: h[4] }))
    };
  }
  renderVals() { return { ...this._rv(), deadOn: !!(this.state && this.state.deadMsg), deadMsg: (this.state && this.state.deadMsg) || '', deadHide: () => this.setState({ deadMsg: '' }), dead0: () => this.setState({ deadMsg: "Log bodyweight: today's value, or fill from Health Connect if connected." }),  theme: this.props.dark ? 'dk' : 'lt' }; }
}
