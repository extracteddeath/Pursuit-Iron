// GENERATED demo logic from GymsTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { gym: 0, unit: 'lb', pairs: { 45: 4, 35: 1, 25: 2, 10: 2, 5: 2, 2.5: 2 }, mach: [true, true, true, false, true] }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const kg = S.unit === 'kg', cv = (lb) => kg ? (Math.round(lb * 0.4536 * 4) / 4) : lb;
    const ws = [45, 35, 25, 10, 5, 2.5];
    const max = 45 + 2 * ws.reduce((a, w) => a + w * S.pairs[w], 0);
    return {
      unit: S.unit,
      gyms: [['Home gym', '34 items · default'], ['Commercial gym', 'Full gym preset']].map((g, i) => ({ t: g[0], d: g[1], ...chip(S.gym === i), pick: () => set({ gym: i }) })),
      defTxt: S.gym === 0 ? 'This gym' : 'Home gym', defFg: S.gym === 0 ? 'var(--p)' : 'var(--osv)',
      units: ['lb', 'kg'].map(t => ({ t, ...seg(S.unit === t), pick: () => set({ unit: t }) })),
      bars: [['Olympic barbell', 'Squat, bench, deadlift', 45], ['EZ curl bar', 'Curls and skull crushers', 25], ['Smith machine', 'Counterbalanced: counts as 0', 0]].map(b => ({ n: b[0], d: b[1], w: cv(b[2]) + ' ' + S.unit })),
      maxLoad: cv(max) + ' ' + S.unit,
      plates: ws.map(w => ({ w: cv(w), n: S.pairs[w], vw: w >= 25 ? '12px' : (w >= 10 ? '9px' : '6px'), vh: w >= 35 ? '36px' : (w >= 25 ? '30px' : (w >= 10 ? '24px' : '16px')), c: w >= 25 ? 'var(--p)' : (w >= 10 ? '#C9A35A' : 'var(--osv)'),
        dn: () => set({ pairs: { ...S.pairs, [w]: Math.max(0, S.pairs[w] - 1) } }), upb: () => set({ pairs: { ...S.pairs, [w]: S.pairs[w] + 1 } }) })),
      machines: [['Hack squat · A', 'Plate-loaded, sled 75 lb'], ['Leg press', 'Plate-loaded, sled 110 lb'], ['Seated leg curl', 'Selectorized, 10 lb steps'], ['Hack squat · B', 'Other gym; separate history'], ['V-bar, rope, straight bar', 'Cable attachments']]
        .map((m, i) => ({ n: m[0], d: m[1], sw: sw(S.mach[i]), flip: () => { const a = S.mach.slice(); a[i] = !a[i]; set({ mach: a }); } }))
    };
  }
  renderVals() { return { ...this._rv(), deadOn: !!(this.state && this.state.deadMsg), deadMsg: (this.state && this.state.deadMsg) || '', deadHide: () => this.setState({ deadMsg: '' }), dead0: () => this.setState({ deadMsg: 'Adds a gym: name, units, bars, plates and machines. Lifts not available there get swapped in review.' }),  theme: this.props.dark ? 'dk' : 'lt' }; }
}
