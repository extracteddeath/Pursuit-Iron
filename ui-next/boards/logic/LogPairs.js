// GENERATED demo logic from LogPairs.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Pick partner", "Choose mode", "Paired", "Started"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ s: 1 }),
      b1: () => set({ s: 1 }),
      b2: () => set({ s: 2, toast: "Alternate chosen." }),
      b3: () => set({ s: 2, toast: "One after the other chosen." }),
      b4: () => set({ s: 0 }),
      b5: () => set({ s: 1 }),
      b6: () => set({ s: 0, toast: "Unpaired. Sets keep their progress." }),
      b7: () => set({ s: 0 }),
      b8: () => set({ toast: "Unpaired. 2 logged sets kept." }),
      b9: () => set({ toast: "Remaining sets switch to one after the other." })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
