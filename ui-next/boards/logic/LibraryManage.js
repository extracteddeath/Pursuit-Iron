// GENERATED demo logic from LibraryManage.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["All", "Switch active", "Options", "Delete", "Empty"];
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
      b6: () => set({ s: 2 }),
      b7: () => set({ s: 2 }),
      b8: () => set({ s: 2 }),
      b9: () => set({ s: 2 }),
      b10: () => set({ s: 2 }),
      b11: () => set({ s: 2 }),
      b12: () => set({ toast: "Workout saved; program switched." }),
      b13: () => set({ toast: "Switch queued." }),
      b14: () => set({ toast: "Opens builder with these settings." }),
      b15: () => set({ toast: "Archived." }),
      b16: () => set({ s: 3 }),
      b17: () => set({ toast: "Deleted. Undo for 10 s, or restore from Archived for 30 days." }),
      b18: () => set({ s: 0 })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
