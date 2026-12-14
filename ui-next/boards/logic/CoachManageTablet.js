// GENERATED demo logic from CoachManageTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { pause: false, cad: 0, l1: 2, l2: 2, auto: false, p: {vol:true,deload:true,ex:true,phase:true,split:false,freq:false}, rev: {} }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const H = [['✓', 'Next block approved', 'Approved Dec 12 · plan v14', 'var(--pc)', 'var(--opc)', 'Undo'], ['↺', 'Deload approved', 'Undone Nov 22 · approved Nov 21 · plan v12', 'var(--sch)', 'var(--osv)', ''], ['✕', 'Exercise swap declined', 'Declined Nov 15 · nothing changed', 'var(--sch)', 'var(--osv)', ''], ['✓', 'Coaching settings changed', 'Approved Nov 9 · plan v11', 'var(--pc)', 'var(--opc)', '']];
    return {
      pT: S.pause ? 'Auto Coach is paused' : 'Auto Coach is on', pD: S.pause ? 'Your plan runs as written. Nothing is reviewed until you resume.' : 'Next check-in after today: block 3 ends.', pBtn: S.pause ? 'Resume' : 'Pause', pBg: S.pause ? 'var(--sch)' : 'var(--pc)', pFg: S.pause ? 'var(--os)' : 'var(--opc)', flipPause: () => set({ pause: !S.pause }),
      cadTxt: 'At the end of each block Auto Coach looks at what you logged and drafts the next block for your approval.',
      perms: [['vol','Sets per muscle','Add or remove weekly sets where your results show it'],['deload','Deloads','Plan a lighter week when fatigue builds'],['ex','Exercise swaps','Replace a lift that has stalled; favourites stay'],['phase','Phase','Move between building, strength and peaking'],['split','Split','Change how muscles are spread across days'],['freq','Training days','Change how many days a week you train']].map(([k,t,d])=>({ t, d, sw: sw(S.p[k]), flip: () => set({ p: { ...S.p, [k]: !S.p[k] } }) })),
      reads: ['Logged sets, reps and effort (RIR)', 'Finish-page muscle feedback', 'Injury reports'].map(t => ({ t })),
      toastOn: false, toast: '', hideToast: () => {},
      hist: H.map((h, i) => S.rev[i] === 2 ? { k: '↺', t: h[1], d: 'Undone just now · ' + h[2].toLowerCase(), bg: 'var(--sch)', fg: 'var(--osv)', canUndo: false, ul: '', undo: () => {} } : ({ k: h[0], t: h[1], d: h[2], bg: h[3], fg: h[4], canUndo: !!h[5], ul: S.rev[i] === 1 ? 'Confirm' : h[5], undo: () => set({ rev: { ...S.rev, [i]: (S.rev[i] || 0) + 1 } }) }))
    };
  }
  renderVals() { return { ...this._rv(), engOn: true, theme: this.props.dark ? 'dk' : 'lt' }; }
}
