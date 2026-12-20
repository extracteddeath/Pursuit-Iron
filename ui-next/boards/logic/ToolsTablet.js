// GENERATED demo logic from ToolsTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { tab: 0, target: '257.5', bar: 45, w: '240', r: '8' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const inv = { 45: 4, 35: 1, 25: 2, 10: 2, 5: 2, 2.5: 2 };
    const t = Number(S.target) || 0;
    let side = Math.max(0, (t - S.bar) / 2); const used = [];
    [45, 35, 25, 10, 5, 2.5].forEach(p => { let n = inv[p]; while (n > 0 && side >= p - 1e-9) { used.push(p); side -= p; n--; } });
    const ach = S.bar + 2 * used.reduce((a, b) => a + b, 0);
    const e1 = (w, r) => w * (1 + r / 30);
    const W = Number(S.w) || 0, R = Math.min(12, Math.max(1, Number(S.r) || 1));
    const E = Math.round(e1(W, R));
    const dn5 = (x) => Math.max(45, Math.floor(x / 5) * 5);
    return {
      tabs: ['Plates', '1RM', 'RIR loads'].map((x, i) => ({ t: x, ...seg(S.tab === i), pick: () => set({ tab: i }) })),
      tPlates: S.tab === 0, tMax: S.tab === 1, tRir: S.tab === 2,
      target: S.target, setTarget: (e) => set({ target: e.target.value.replace(/[^0-9.]/g, '') }),
      barOpts: [[45, 'Olympic 45'], [25, 'EZ 25'], [0, 'Smith 0']].map(([b, x]) => ({ t: x, ...chip(S.bar === b), pick: () => set({ bar: b }) })),
      plateVis: used.map(v => ({ w: v >= 25 ? '16px' : (v >= 10 ? '12px' : '8px'), h: v >= 35 ? '88px' : (v >= 25 ? '72px' : (v >= 10 ? '52px' : '34px')), c: v >= 25 ? 'var(--p)' : (v >= 10 ? '#C9A35A' : 'var(--osv)') })),
      perSide: used.length ? used.join(' · ') + ' per side' : 'Empty bar',
      achTxt: Math.abs(ach - t) < 1e-9 ? 'Exactly ' + ach + ' lb' : 'Closest you can load: ' + ach + ' lb (' + (t - ach > 0 ? '−' : '+') + Math.abs(Math.round((t - ach) * 10) / 10) + ')',
      achFg: Math.abs(ach - t) < 1e-9 ? 'var(--osv)' : 'var(--err)',
      w: S.w, r: S.r, setW: (e) => set({ w: e.target.value.replace(/[^0-9.]/g, '') }), setR: (e) => set({ r: e.target.value.replace(/[^0-9]/g, '') }),
      e1: E + ' lb', e1Note: Number(S.r) > 12 ? 'Reps capped at 12: estimates past that are unreliable.' : 'Epley, from ' + R + ' × ' + W,
      pct: [[95, '≈2 reps'], [90, '≈4 reps'], [85, '≈6 reps'], [80, '≈8 reps'], [75, '≈10 reps'], [70, '≈13 reps']].map(([p, d]) => ({ p: p + '%', d, v: dn5(E * p / 100) + ' lb' })),
      rirRows: [3, 5, 6, 8, 10, 12].map(r => ({ r, v: [0, 1, 2, 3].map(x => String(dn5(304 / (1 + (r + x) / 30)))) }))
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
