// GENERATED demo logic from LogFocus.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Focus", "Resting", "Amplifier", "Settings"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ toast: "180 lb" }),
      b1: () => set({ toast: "190 lb" }),
      b2: () => set({ toast: "7 reps" }),
      b3: () => set({ toast: "9 reps" }),
      b4: () => set({ toast: "Logged 185 \u00d7 8." }),
      b5: () => set({ s: 0, toast: "Back to the full logger." }),
      b6: () => set({  }),
      b7: () => set({  }),
      b8: () => set({  }),
      b9: () => set({  })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
