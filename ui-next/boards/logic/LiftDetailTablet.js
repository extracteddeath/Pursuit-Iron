// GENERATED demo logic from LiftDetailTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["e1RM", "Top load", "Reps at load", "Workload", "Other equipment", "Not enough"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({  }),
      b1: () => set({ s: 4 }),
      b2: () => set({ s: 0 }),
      b3: () => set({ s: 1 }),
      b4: () => set({ s: 2 }),
      b5: () => set({ s: 3 }),
      b6: () => set({ s: 0 }),
      b7: () => set({ s: 1 }),
      b8: () => set({ s: 2 }),
      b9: () => set({ s: 3 }),
      b10: () => set({ s: 0 }),
      b11: () => set({ s: 1 }),
      b12: () => set({ s: 2 }),
      b13: () => set({ s: 3 }),
      b14: () => set({ s: 0 }),
      b15: () => set({ s: 1 }),
      b16: () => set({ s: 2 }),
      b17: () => set({ s: 3 }),
      b18: () => set({ s: 0 }),
      b19: () => set({ s: 1 }),
      b20: () => set({ s: 2 }),
      b21: () => set({ s: 3 }),
      b22: () => set({  }),
      b23: () => set({  }),
      b24: () => set({ s: 0 }),
      b25: () => set({ s: 1 }),
      b26: () => set({ s: 2 }),
      b27: () => set({ s: 3 })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
