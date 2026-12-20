// GENERATED demo logic from Schedule.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Flexible", "Weekdays", "Missed", "Move one", "Preview"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({  }),
      b1: () => set({  }),
      b2: () => set({  }),
      b3: () => set({  }),
      b4: () => set({  }),
      b5: () => set({  }),
      b6: () => set({  }),
      b7: () => set({ s: 4, toast: "Today is Full Body C." }),
      b8: () => set({ s: 4, toast: "Full Body C skipped. Restore from Plan." }),
      b9: () => set({ s: 4 }),
      b10: () => set({  }),
      b11: () => set({  }),
      b12: () => set({  }),
      b13: () => set({  }),
      b14: () => set({ s: 4 }),
      b15: () => set({ s: 0 })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
