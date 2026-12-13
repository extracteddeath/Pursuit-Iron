// GENERATED demo logic from WorkoutPrepTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Review", "Calibrate", "Shortened", "Not feasible", "Loading"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({  }),
      b1: () => set({ s: 1 }),
      b2: () => set({ s: 0 }),
      b3: () => set({ s: 2 }),
      b4: () => set({ s: 2 }),
      b5: () => set({ s: 2 }),
      b6: () => set({ s: 2 }),
      b7: () => set({  }),
      b8: () => set({  }),
      b9: () => set({ toast: "Swaps shown inline below." }),
      b10: () => set({ s: 0 }),
      b11: () => set({ s: 2 }),
      b12: () => set({ s: 2 }),
      b13: () => set({ s: 2 }),
      b14: () => set({ s: 0 }),
      b15: () => set({  }),
      b16: () => set({  }),
      b17: () => set({  }),
      b18: () => set({  }),
      b19: () => set({ s: 2 }),
      b20: () => set({ toast: "Only Back Squat is kept." })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
