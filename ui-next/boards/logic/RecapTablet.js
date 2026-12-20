// GENERATED demo logic from RecapTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { share: false, fmt: 0, w: true, feel: 1 }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const rad = (i, n) => n === 1 ? '24px' : i === 0 ? '24px 24px 8px 8px' : i === n - 1 ? '8px 8px 24px 24px' : '8px';
    const prs = [['Back Squat', 'Estimated 1RM · 250 × 8 at 2 RIR', '309', '+5 lb'], ['Cable Lateral Raise', 'Most reps at 25 lb', '16', '+2 reps']];
    const nx = [['↑', 'Back Squat', 'Top set hit 8 reps at 2 RIR', '250 × 6–8', 1], ['↑', 'Chest-Supported Row', 'Top of the range on all sets', '75 × 8–12', 1], ['=', 'Incline DB Press', 'Build reps at the same load', '65 × 9–12', 0], ['↑', 'Romanian Deadlift', 'Linear: session succeeded', '255 × 8', 1], ['=', 'Lateral Raise + Wrist Curl', 'Superset A, unchanged', '25 · 50', 0]];
    const mus = [['Quads', 13, 4, 12], ['Back', 15, 3, 14], ['Chest', 13, 3, 14], ['Hamstrings', 10, 3, 10], ['Side delts', 13, 3, 12], ['Forearms', 6, 3, 6]];
    const mx = 18;
    const feel = [['Easy', 'had more in me'], ['Right', 'as planned'], ['Hard', 'ground it out']];
    return {
      hero: [['58:12', 'time'], ['19/19', 'sets'], ['18.4k', 'lb moved'], ['2', 'PRs']].map(([v, l]) => ({ v, l })),
      prs: prs.map((p, i) => ({ n: p[0], d: p[1], v: p[2], up: p[3], rad: rad(i, prs.length) })),
      next: nx.map(n => ({ ic: n[0], n: n[1], why: n[2], t: n[3], bg: n[4] ? 'var(--pc)' : 'var(--sch)', fg: n[4] ? 'var(--opc)' : 'var(--osv)' })),
      mus: mus.map(([n, w, t, g]) => ({ n, v: w + ' · +' + t, wk: (w / mx * 100).toFixed(1) + '%', tx: ((w - t) / mx * 100).toFixed(1) + '%', td: (t / mx * 100).toFixed(1) + '%', tg: (g / mx * 100).toFixed(1) + '%' })),
      feel: feel.map(([t, d], i) => ({ t, d, ...chip(S.feel === i), r: S.feel === i ? '16px' : '999px', pick: () => set({ feel: i }) })),
      feelTxt: ['Logged. Auto Coach reads this alongside your RIR: easy sessions make it likelier to add load or sets next block.', 'Logged. Matches what your RIR said, so nothing extra changes.', 'Logged. Auto Coach weighs this when drafting Block 4, and will keep a deload in reach.'][S.feel],
      share: S.share, openShare: () => set({ share: true }), closeShare: () => set({ share: false }),
      fmts: ['Story', 'Square'].map((t, i) => ({ t, ...seg(S.fmt === i), pick: () => set({ fmt: i }) })),
      cardW: S.fmt === 0 ? '168px' : '236px', cardH: S.fmt === 0 ? '298px' : '236px',
      sw1: sw(S.w), flipW: () => set({ w: !S.w }), cardVol: S.w ? ' · 18,420 lb' : '',
      cardPrs: prs.map(p => ({ n: p[0], v: S.w ? p[2] + (p[0] === 'Back Squat' ? ' e1RM' : ' reps') : 'PR' }))
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
