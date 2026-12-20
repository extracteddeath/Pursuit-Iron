// GENERATED demo logic from VolumeAnalytics.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const wk = S.wk ?? 4, mode = S.mode ?? 2;
    const data = [['Chest', 14, 2, 16, 8, 20], ['Back', 13, 3, 13, 10, 20], ['Quads', 12, 1, 12, 8, 18], ['Biceps', 10, 6, 10, 6, 16], ['Traps', 8, 2, 8, 4, 12], ['Calves', 0, 0, 0, 0, 12]];
    const max = 24, pc = v => (Math.min(v, max) / max * 100).toFixed(1) + '%';
    return {
      toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }), sub: 'Weekly working sets · 6 weeks',
      weeks: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'].map((t, i) => ({ t, on: wk === i ? 'true' : 'false', r: wk === i ? '12px' : '999px', bg: wk === i ? 'var(--p)' : 'var(--sch)', fg: wk === i ? 'var(--op)' : 'var(--os)', pick: () => set({ wk: i }) })),
      modes: ['Actual', 'Planned', 'Both'].map((t, i) => ({ t, on: mode === i ? 'true' : 'false', bg: mode === i ? 'var(--s)' : 'transparent', pick: () => set({ mode: i }) })),
      noteOn: wk === 2, noteT: 'Week 3 is incomplete', noteD: '2 workouts were imported without set types, so this week is partly counted, not zero.',
      rows: data.map(([m, d, c, p, lo, hi]) => ({ m, d: mode === 1 ? 'plan ' + p : mode === 0 ? d + ' direct + ' + c + ' credited' : d + ' direct + ' + c + ' credited · plan ' + p,
        bandL: pc(lo), bandW: (parseFloat(pc(hi)) - parseFloat(pc(lo))).toFixed(1) + '%', dirW: mode === 1 ? '0%' : pc(d), credW: mode === 1 ? '0%' : pc(c), planL: pc(p), planC: mode === 0 ? 'transparent' : 'var(--os)' })),
      legend: 'Solid: sets that train the muscle directly. Faded: credited indirect work at a fraction. Line: planned. Shaded band: your program\'s range for that muscle, not a universal guideline.',
      trendT: 'Muscles in your program\'s range', trend: [5, 6, 7, 7, 8, 6].map((v, i) => ({ v: String(v), l: 'W' + (i + 1), h: (v / 10 * 70).toFixed(0) + '%', bg: i === wk ? 'var(--p)' : 'var(--pc)' })),
      trendNote: 'Out of 10 trained muscles. Weeks that can\'t be compared (imported, interrupted or shortened) are marked.'
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
