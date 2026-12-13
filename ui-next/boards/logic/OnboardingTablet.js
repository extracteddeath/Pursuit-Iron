// GENERATED demo logic from OnboardingTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { step: 0, path: 0, unit: 'lb', exp: 1, gym: 0 }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const card = (on) => ({ on: on ? 'true' : 'false', r: on ? '16px' : '24px', bg: on ? 'var(--p)' : 'var(--scl)', fg: on ? 'var(--op)' : 'var(--os)' });
    const restore = S.path > 0;
    return {
      bars: [0, 1, 2].map(i => i <= S.step ? 'var(--p)' : 'var(--schh)'),
      s0: S.step === 0, s1new: S.step === 1 && !restore, s1restore: S.step === 1 && restore, s2: S.step === 2, showFoot: S.step < 2,
      units: ['lb', 'kg'].map(t => ({ t, ...seg(S.unit === t), pick: () => set({ unit: t }) })),
      paths: [['Start fresh', 'Build a program from your goal, schedule and gym'], ['Restore a backup', 'Bring back programs, history and settings from a file'], ['Upgrade from the old app', 'Your programs and history carry over automatically']]
        .map((p, i) => ({ t: p[0], d: p[1], ...card(S.path === i), pick: () => set({ path: i }) })),
      exp: [['New to lifting', 'Under a year of consistent training'], ['Intermediate', '1–4 years; you know RIR and progression'], ['Advanced', '4+ years; progress takes planning']].map((e, i) => ({ t: e[0], d: e[1], ...card(S.exp === i), pick: () => set({ exp: i }) })),
      gyms: [['Full gym', 'Barbells, machines, cables'], ['Home gym', 'Rack, barbell, dumbbells'], ['Dumbbells only', 'Adjustable or fixed'], ['Bodyweight', 'Bands and a bar']].map((g, i) => ({ t: g[0], d: g[1], ...card(S.gym === i), pick: () => set({ gym: i }) })),
      restoreTitle: S.path === 1 ? 'Restore pursuit-iron-backup.json' : 'We found your old app data',
      restoreText: S.path === 1 ? 'Encrypted backup from Dec 10. Enter its passphrase on the next step if asked.' : 'Nothing is changed until you continue. Programs, history and settings move over as they are.',
      restoreRows: [{ t: 'Programs', v: '3 · SekuFit Cycle active' }, { t: 'Workouts', v: '142' }, { t: 'Personal records', v: '38' }, { t: 'Gyms', v: '2 · Home gym default' }],
      doneTitle: restore ? 'Welcome back' : 'Now, your program',
      doneText: restore ? 'Everything is in place. Today shows your next session.' : 'Pick a goal, days and split. You review the exact sets and time before anything is created.',
      doneHref: restore ? 'Main.dc.html' : 'Builder.dc.html', doneCta: restore ? 'Go to Today' : 'Build my program',
      back: () => S.step > 0 && set({ step: S.step - 1 }), backFg: S.step > 0 ? 'var(--p)' : 'var(--ol)',
      next: () => set({ step: Math.min(2, S.step + 1) }), nextLbl: S.step === 1 && restore ? (S.path === 1 ? 'Restore' : 'Upgrade') : 'Continue'
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
