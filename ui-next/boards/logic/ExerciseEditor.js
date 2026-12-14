// GENERATED demo logic from ExerciseEditor.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Create", "Duplicate", "Detail", "Edit mapping"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ s: 1 }),
      b1: () => set({  }),
      b2: () => set({ s: 2 }),
      b3: () => set({ toast: "6 sessions moved." }),
      b4: () => set({  })
      }
    };
  }
  renderVals() { return { ...this._rv(), modes: [['base', 'Like an existing one'], ['indep', 'Define it yourself']].map(([k, t]) => ({ k, t, on: (this.state.mode || 'base') === k ? 'true' : 'false', bg: (this.state.mode || 'base') === k ? 'var(--s)' : 'transparent', pick: () => this.setState({ mode: k }) })), defOn: this.state.mode === 'indep', baseHdOn: this.state.mode !== 'indep', fams: [['Curl · biceps', 1], ['Triceps extension · triceps', 0], ['Lateral raise · side delts', 0], ['Leg curl · hamstrings', 0], ['Calf raise · calves', 0], ['Shrug · traps', 0]].map(([t, on]) => ({ t, on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)', pick: () => {} })), equips: [['Machine', 0], ['Cable', 1], ['Dumbbell', 0]].map(([t, on]) => ({ t, on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)', pick: () => {} })), secs: [['forearms', 1], ['front delts', 0], ['chest', 0]].map(([t, on]) => ({ t, on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)', pick: () => {} })), reps: [['6–12', 0], ['8–15', 1], ['10–20', 0], ['12–25', 0]].map(([t, on]) => ({ t, on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)', pick: () => {} })), defNote: 'Isolation lifts only. You choose what it trains; nothing is borrowed from another exercise. Usable in Quick workouts now, not yet in programs.',  theme: this.props.dark ? 'dk' : 'lt' }; }
}
