// GENERATED demo logic from ProgramLibraryTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { tab: 0, tf: 'All', code: '', arch: false }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const mine = [['SekuFit Cycle', 'ACTIVE', 'Cycle · 5 days · block 3 of 4 · Auto Coach', 'var(--pc)', 'var(--opc)', ['Open', 'Duplicate', 'Share code']], ['Arm pump', 'ROUTINE', 'Routine · 4 lifts · ~25 min', 'var(--scl)', 'var(--os)', ['Start', 'Edit', 'Share code']], ['Hotel gym', 'ROUTINE', 'Routine · 5 lifts · dumbbells only', 'var(--scl)', 'var(--os)', ['Start', 'Edit', 'Share code']], ['Strength block, spring', 'FINISHED', 'Fixed · 4 days · ended Apr 12 · history kept', 'var(--sch)', 'var(--os)', ['Use again', S.arch ? 'Restore' : 'Archive']]];
    const tpls = [['SekuFit Cycle', 'Full body · hypertrophy to strength', '5 d', 'Full body'], ['Upper / Lower', 'Balanced split · 6-week blocks', '4 d', 'Split'], ['Push / Pull / Legs', 'Higher volume · 6 days', '6 d', 'Split'], ['Minimal full body', '3 lifts a day · 45 min', '3 d', 'Full body'], ['Dumbbell only', 'Home or hotel', '3–4 d', 'Equipment']];
    const NAV = { Open: 'Plan.dc.html', Start: 'Workout.dc.html', Edit: 'Program.dc.html', Duplicate: 'Builder.dc.html', 'Use again': 'Builder.dc.html' };
    const c = S.code.replace(/[^A-Za-z0-9]/g, '');
    return {
      tabs: ['Yours', 'Templates', 'Code'].map((t, i) => ({ t, ...seg(S.tab === i), pick: () => set({ tab: i }) })),
      tMine: S.tab === 0, tTpl: S.tab === 1, tCode: S.tab === 2,
      mine: mine.map(m => ({ n: m[0], tag: m[1] === 'FINISHED' && S.arch ? 'ARCHIVED' : m[1], d: m[2], bg: m[3], fg: m[4], acts: m[5].map(t => ({ t, href: NAV[t] || '', isLink: !!NAV[t], isBtn: !NAV[t], go: () => { if (t === 'Archive' || t === 'Restore') return set({ arch: !S.arch, toast: t === 'Archive' ? m[0] + ' archived. History stays in Progress.' : m[0] + ' restored.' }); if (t === 'Share code') set({ toast: 'Code PI-7K2M-Q9XD copied. It holds the plan structure only.' }); } })) })), toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      tf: ['All', 'Full body', 'Split', 'Equipment'].map(t => ({ t, ...chip(S.tf === t), pick: () => set({ tf: t }) })),
      tpl: tpls.filter(t => S.tf === 'All' || t[3] === S.tf).map(t => ({ n: t[0], d: t[1], days: t[2] })),
      code: S.code, setCode: (e) => set({ code: e.target.value.toUpperCase().slice(0, 12) }), codeOk: c.length >= 10, codeBad: c.length > 0 && c.length < 10 && S.code.length >= 6
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
