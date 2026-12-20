// GENERATED demo logic from TodayRestTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { anyway: false, sore: [] }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const sores = ['Quads', 'Glutes', 'Upper back', 'Chest', 'Not sore'];
    const ss = S.sore;
    return {
      anyway: S.anyway, openAnyway: () => set({ anyway: !S.anyway }),
      extras: [['Arms and delts', '20 min · curls, raises, pushdowns'], ['Conditioning', 'Bike or rower · 15–25 min, easy'], ['Mobility', '10 min · hips, T-spine, ankles']].map(e => ({ t: e[0], d: e[1] })),
      rec: [['Sleep', '7h 45m', '+35 min vs avg', 'var(--p)'], ['Resting HR', '52', '−2 vs avg', 'var(--p)'], ['Weekly sets', '74', 'on target', 'var(--osv)']].map(r => ({ l: r[0], v: r[1], d: r[2], c: r[3] })),
      sore: sores.map(t => ({ t, ...chip(ss.includes(t)), pick: () => set({ sore: t === 'Not sore' ? ['Not sore'] : (ss.includes(t) ? ss.filter(x => x !== t) : ss.filter(x => x !== 'Not sore').concat(t)) }) })),
      soreTxt: !ss.length ? 'Optional. Soreness that lasts into a training day helps Auto Coach decide on volume.' : ss.includes('Not sore') ? 'Noted: fully recovered.' : 'Noted for ' + ss.join(', ').toLowerCase() + '. Tomorrow\'s warm-ups add a ramp set for these.',
      week: [['M', 'Done'], ['T', 'Done'], ['W', 'Rest'], ['T', 'Done'], ['F', 'Done'], ['S', 'Done'], ['S', 'Today']].map(([d, s], i) => ({ d, s, bg: i === 6 ? 'var(--p)' : s === 'Done' ? 'var(--pc)' : 'var(--sch)', fg: i === 6 ? 'var(--op)' : s === 'Done' ? 'var(--opc)' : 'var(--osv)' }))
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
