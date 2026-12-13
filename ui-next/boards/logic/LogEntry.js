// GENERATED demo logic from LogEntry.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Before log", "Keypad", "Logged", "Correct", "Unknown effort"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ toast: "RIR set to 0." }),
      b1: () => set({ toast: "RIR set to 1." }),
      b2: () => set({ toast: "RIR set to 2." }),
      b3: () => set({ toast: "RIR set to 3." }),
      b4: () => set({ toast: "RIR set to 4+." }),
      b5: () => set({ toast: "Effort left as unknown. Nothing is filled in for you." }),
      b6: () => set({ s: 2 }),
      b7: () => set({ toast: "RIR set to 0." }),
      b8: () => set({ toast: "RIR set to 1." }),
      b9: () => set({ toast: "RIR set to 2." }),
      b10: () => set({ toast: "RIR set to 3." }),
      b11: () => set({ toast: "RIR set to 4+." }),
      b12: () => set({ toast: "Effort left as unknown. Nothing is filled in for you." }),
      b13: () => set({ s: 2 }),
      b14: () => set({ s: 3 }),
      b15: () => set({  }),
      b16: () => set({  }),
      b17: () => set({  }),
      b18: () => set({  }),
      b19: () => set({  }),
      b20: () => set({  }),
      b21: () => set({ s: 2 }),
      b22: () => set({ s: 2, toast: "Set 3 corrected to 185 \u00d7 7 \u00b7 RIR 2." })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
