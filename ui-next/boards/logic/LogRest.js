// GENERATED demo logic from LogRest.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Running", "Collapsed", "Paused", "Custom", "Adaptive", "Pair rest", "Over", "Interrupted"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ toast: "\u221215 s." }),
      b1: () => set({ toast: "+15 s." }),
      b2: () => set({ s: 2 }),
      b3: () => set({ toast: "Restarted at 3:00." }),
      b4: () => set({ s: 6 }),
      b5: () => set({  }),
      b6: () => set({  }),
      b7: () => set({ s: 0 }),
      b8: () => set({ s: 0 }),
      b9: () => set({ toast: "Restarted." }),
      b10: () => set({ toast: "Rest set to 1:30." }),
      b11: () => set({ toast: "Rest set to 2:00." }),
      b12: () => set({ toast: "Rest set to 2:30." }),
      b13: () => set({ toast: "Rest set to 3:00." }),
      b14: () => set({ toast: "Rest set to 4:00." }),
      b15: () => set({  }),
      b16: () => set({  }),
      b17: () => set({ toast: "Rest is 3:30." }),
      b18: () => set({  }),
      b19: () => set({ s: 0 }),
      b20: () => set({ s: 1 })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
