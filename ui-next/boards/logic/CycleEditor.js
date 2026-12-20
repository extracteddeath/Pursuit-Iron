// GENERATED demo logic from CycleEditor.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Blocks", "Edit block", "Adaptation", "Infeasible", "Existing cycle"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ toast: "Moved up." }),
      b1: () => set({ toast: "Moved down." }),
      b2: () => set({ s: 1 }),
      b3: () => set({ toast: "Moved up." }),
      b4: () => set({ toast: "Moved down." }),
      b5: () => set({ s: 1 }),
      b6: () => set({ toast: "Moved up." }),
      b7: () => set({ toast: "Moved down." }),
      b8: () => set({ s: 1 }),
      b9: () => set({ s: 1 }),
      b10: () => set({ s: 2 }),
      b11: () => set({  }),
      b12: () => set({  }),
      b13: () => set({  }),
      b14: () => set({  }),
      b15: () => set({  }),
      b16: () => set({ s: 3 }),
      b17: () => set({ s: 0 }),
      b18: () => set({ s: 0 }),
      b19: () => set({ toast: "Moved up." }),
      b20: () => set({ toast: "Moved down." }),
      b21: () => set({ s: 1 }),
      b22: () => set({ toast: "Moved up." }),
      b23: () => set({ toast: "Moved down." }),
      b24: () => set({ s: 1 }),
      b25: () => set({ toast: "Moved up." }),
      b26: () => set({ toast: "Moved down." }),
      b27: () => set({ s: 1 }),
      b28: () => set({ toast: "Moved up." }),
      b29: () => set({ toast: "Moved down." }),
      b30: () => set({ s: 1 })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
