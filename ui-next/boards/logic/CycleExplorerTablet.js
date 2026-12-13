// GENERATED demo logic from CycleExplorerTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Current", "Past block", "Draft block", "Advance", "Remove deload"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ s: 1 }),
      b1: () => set({ s: 1 }),
      b2: () => set({ s: 0 }),
      b3: () => set({ s: 2 }),
      b4: () => set({ toast: "Preview of Monday." }),
      b5: () => set({ s: 3 }),
      b6: () => set({ s: 1 }),
      b7: () => set({ s: 1 }),
      b8: () => set({ s: 0 }),
      b9: () => set({ s: 2 }),
      b10: () => set({ s: 1 }),
      b11: () => set({ s: 1 }),
      b12: () => set({ s: 0 }),
      b13: () => set({ s: 2 }),
      b14: () => set({ s: 4 }),
      b15: () => set({ toast: "Shows a review before removing." }),
      b16: () => set({ toast: "Block 4 started." }),
      b17: () => set({ s: 0 }),
      b18: () => set({ toast: "Deload removed. Undo in the program menu." }),
      b19: () => set({ s: 2 })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
