// GENERATED demo logic from StrengthStandardsTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { bw: 180, sex: 'male', age: 28, editing: false, basis: 'e1' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const wave = (W, p, H = 12, A = 3, L = 22) => { const x1 = Math.max(0, Math.min(1, p)) * W, y = H / 2; let d = 'M0,' + y; for (let x = 2; x <= x1; x += 2) d += ' L' + x + ',' + (y + A * Math.sin(x / L * 2 * Math.PI)).toFixed(2); const gap = p > 0 && p < 1 ? 8 : 0; return { on: d, off: x1 + gap < W ? 'M' + (x1 + gap) + ',' + y + ' L' + W + ',' + y : 'M0,0' }; };
    const LV = ['Untrained', 'Beginner', 'Novice', 'Intermediate', 'Advanced', 'Elite'];
    const COL = ['var(--schh)', '#C9C2B8', '#E3C27A', '#D9A17C', '#B5654C', '#7A2E1D'];
    const af = (a) => a < 14 ? .8 : a < 17 ? .9 : a < 19 ? .96 : a <= 33 ? 1 : a <= 39 ? .97 : a <= 44 ? .93 : a <= 49 ? .89 : a <= 54 ? .84 : a <= 59 ? .79 : .74;
    const k = S.bw * (S.sex === 'female' ? .72 : 1) * af(S.age);
    const L = [['Back Squat', [.75, 1.25, 1.5, 2.25, 2.75], 304, 250], ['Bench Press', [.5, .75, 1, 1.5, 2], 232, 215], ['Deadlift', [1, 1.5, 2, 2.5, 3], 474, 470], ['Overhead Press', [.35, .56, .8, 1.1, 1.4], 140, 125], ['Barbell Row', [.5, .75, 1, 1.35, 1.7], 185, 175]];
    const est = S.basis === 'e1';
    const rows = L.map(([n, m, e, a]) => { const v = est ? e : a, th = m.map(x => Math.round(x * k)); const idx = th.filter(t => v >= t).length;
      const lo = idx === 0 ? 0 : th[idx - 1], hi = idx < 5 ? th[idx] : th[4] * 1.15; const within = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
      return { n, v, th, idx, pos: ((idx + within) / 6 * 100).toFixed(1) + '%', within }; });
    const score = Math.round(rows.reduce((a, r) => a + (r.idx + r.within) / 6 * 100, 0) / rows.length);
    const weakest = rows.reduce((a, r) => (r.idx + r.within) < (a.idx + a.within) ? r : a);
    const clubLift = L.slice(0, 3), cTot = clubLift.reduce((a, l) => a + (est ? l[2] : l[3]), 0);
    const tiers = [600, 800, 1000, 1200, 1500], nextTier = tiers.find(t => cTot < t) || 1500, prevTier = [...tiers].reverse().find(t => cTot >= t) || 0;
    const ov = (i) => i >= 5 ? 'Elite' : LV[i];
    return {
      score, scoreDash: (score / 100 * 276.5).toFixed(1) + ' 276.5', overall: ov(Math.round(rows.reduce((a, r) => a + r.idx, 0) / rows.length)),
      cohort: (S.sex === 'female' ? 'Women' : 'Men') + ', age ' + S.age + ', ' + S.bw + ' lb · ' + (est ? 'best e1RM' : 'heaviest logged'),
      profile: [['Bodyweight', S.bw + ' lb'], ['Sex', S.sex === 'female' ? 'Female' : 'Male'], ['Age', String(S.age)]].map(p => ({ l: p[0], v: p[1], edit: () => set({ editing: true }) })),
      editing: S.editing, doneEdit: () => set({ editing: false }), bw: S.bw, age: S.age,
      bwDn: () => set({ bw: S.bw - 1 }), bwUp: () => set({ bw: S.bw + 1 }), ageDn: () => set({ age: Math.max(14, S.age - 1) }), ageUp: () => set({ age: Math.min(90, S.age + 1) }),
      sexes: [['male', 'Male'], ['female', 'Female']].map(([v, t]) => ({ t, ...seg(S.sex === v), pick: () => set({ sex: v }) })),
      next: weakest.idx < 5, nextT: weakest.n + ' ' + weakest.th[weakest.idx] + ' lb → ' + LV[weakest.idx + 1],
      nextD: 'Now ' + weakest.v + ' lb · +' + (weakest.th[weakest.idx] - weakest.v) + ' lb moves your score the most',
      basis: [['e1', 'Estimated'], ['act', 'Logged']].map(([v, t], i) => { const on = S.basis === v; return { t, on: on ? 'true' : 'false', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)', r: on ? '12px' : (i ? '6px 18px 18px 6px' : '18px 6px 6px 18px'), pick: () => set({ basis: v }) }; }),
      lifts: rows.map(r => ({ n: r.n, v: r.v + ' lb', x: (r.v / S.bw).toFixed(2) + '× bw', pos: r.pos, lvl: LV[r.idx], to: r.idx < 5 ? '+' + (r.th[r.idx] - r.v) + ' lb to ' + LV[r.idx + 1] : 'Top of the table',
        bands: COL.map((c, i) => ({ c: i <= r.idx ? c : 'var(--schh)' })) })),
      legend: LV.map((t, i) => ({ t, c: COL[i] })),
      clubTotal: cTot.toLocaleString('en-US') + ' lb', clubBasis: est ? 'estimated · e1RM total' : 'actual · heaviest logged',
      clubWave: wave(318, (cTot - prevTier) / (nextTier - prevTier)), clubPct: Math.round((cTot - prevTier) / (nextTier - prevTier) * 100) + '%', clubNext: nextTier.toLocaleString('en-US') + ' lb club',
      clubLine: cTot >= nextTier ? 'All tiers reached' : (nextTier - cTot) + ' lb to the ' + nextTier.toLocaleString('en-US') + ' lb club' + (est ? ' (estimate only; doesn\'t count)' : ''),
      tiers: tiers.map(t => { const got = cTot >= t && !est, estHit = cTot >= t && est; return { t: t.toLocaleString('en-US') + (got ? ' ✓' : ''), r: got ? '12px' : '999px', bg: got ? 'var(--p)' : (estHit ? 'var(--tc)' : 'var(--sch)'), fg: got ? 'var(--op)' : (estHit ? 'var(--otc)' : 'var(--osv)') }; }),
      clubRows: clubLift.map(l => ({ n: l[0], d: est ? 'e1RM' : 'logged', v: (est ? l[2] : l[3]) + ' lb' }))
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
