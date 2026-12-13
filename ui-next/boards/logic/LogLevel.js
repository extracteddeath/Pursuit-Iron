// GENERATED demo logic from LogLevel.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Average", "Top set", "Custom", "No change", "Protected", "Applied", "Unloadable", "Stale", "Save failed"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ s: 0 }),
      b1: () => set({ s: 1 }),
      b2: () => set({ s: 1 }),
      b3: () => set({ s: 1 }),
      b4: () => set({ s: 2 }),
      b5: () => set({ s: 0, toast: "Closed without changes." }),
      b6: () => set({ s: 5 }),
      b7: () => set({ s: 0 }),
      b8: () => set({ s: 1 }),
      b9: () => set({ s: 1 }),
      b10: () => set({ s: 1 }),
      b11: () => set({ s: 2 }),
      b12: () => set({ s: 3 }),
      b13: () => set({ s: 0 }),
      b14: () => set({ s: 1 }),
      b15: () => set({ s: 1 }),
      b16: () => set({ s: 1 }),
      b17: () => set({ s: 2 }),
      b18: () => set({ toast: "Load set to 125 lb." }),
      b19: () => set({ toast: "Load set to 130 lb." }),
      b20: () => set({ s: 5 }),
      b21: () => set({ s: 0 }),
      b22: () => set({ s: 1 }),
      b23: () => set({ s: 1 }),
      b24: () => set({ s: 1 }),
      b25: () => set({ s: 2 }),
      b26: () => set({ s: 5 }),
      b27: () => set({ s: 0, toast: "Sets 4\u20135 restored to 135 \u00d7 8." }),
      b28: () => set({ s: 0 }),
      b29: () => set({ s: 1 }),
      b30: () => set({ s: 1 }),
      b31: () => set({ s: 1 }),
      b32: () => set({ s: 2 }),
      b33: () => set({ toast: "Uses 30 lb." }),
      b34: () => set({ toast: "Uses 35 lb." }),
      b35: () => set({ s: 0 }),
      b36: () => set({ s: 1 }),
      b37: () => set({ s: 1 }),
      b38: () => set({ s: 1 }),
      b39: () => set({ s: 2 }),
      b40: () => set({ s: 5 }),
      b41: () => set({ s: 5 }),
      b42: () => set({ s: 0 })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
