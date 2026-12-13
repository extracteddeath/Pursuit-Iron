// GENERATED demo logic from CoachManageTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { pause: false, cad: 0, l1: 2, l2: 2, auto: false, r: [true, true, true, false], rev: {} }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const H = [['D', 'Drafted Block 4 · waiting for you', 'Dec 12 · deload week 6, then strength · 4 changes', 'var(--tc)', 'var(--otc)', ''], ['x', 'Declined: swap incline press', 'Nov 21 · you kept it. Block 4 asks again: it has stalled 3 exposures since', 'var(--sch)', 'var(--os)', ''], ['A', 'Approved Block 3', 'Nov 9 · accumulation into overreach · chest +1 set', 'var(--pc)', 'var(--opc)', 'Revert'], ['r', 'Rest +15 s on squat back-offs', 'Nov 14 · applied automatically · small change', 'var(--sch)', 'var(--os)', 'Undo']];
    return {
      pT: S.pause ? 'Auto Coach is paused' : 'Auto Coach is on', pD: S.pause ? 'Your plan runs as written. Nothing is reviewed until you resume.' : 'Next check-in after today: block 3 ends.', pBtn: S.pause ? 'Resume' : 'Pause', pBg: S.pause ? 'var(--sch)' : 'var(--pc)', pFg: S.pause ? 'var(--os)' : 'var(--opc)', flipPause: () => set({ pause: !S.pause }),
      cad: ['Each block', 'Every 2 weeks', 'Weekly'].map((t, i) => ({ t, ...seg(S.cad === i), pick: () => set({ cad: i }) })),
      cadTxt: ['Reviews at the end of each block and drafts the next one.', 'Also checks mid-block; only volume and rest can change mid-block.', 'Checks after each week; mid-block changes stay within your limits.'][S.cad],
      lim1: { val: '±' + S.l1, dn: () => set({ l1: Math.max(0, S.l1 - 1) }), up: () => set({ l1: Math.min(4, S.l1 + 1) }) },
      lim2: { val: String(S.l2), dn: () => set({ l2: Math.max(0, S.l2 - 1) }), up: () => set({ l2: Math.min(5, S.l2 + 1) }) },
      auto: sw(S.auto), flipAuto: () => set({ auto: !S.auto }),
      reads: ['Logged sets and effort', 'Finish-page muscle feedback', 'Soreness you report', 'Sleep and heart rate (context only)'].map((t, i) => ({ t, sw: sw(S.r[i]), flip: () => { const a = S.r.slice(); a[i] = !a[i]; set({ r: a }); } })),
      hist: H.map((h, i) => ({ k: h[0], t: (S.rev[i] ? 'Reverted · ' : '') + h[1], d: h[2], bg: h[3], fg: h[4], canUndo: !!h[5], ul: S.rev[i] ? 'Redo' : h[5], undo: () => set({ rev: { ...S.rev, [i]: !S.rev[i] } }) }))
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
