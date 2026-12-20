// GENERATED demo logic from LogLineup.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Lineup", "Add", "Dose review", "Skipped"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ toast: "Moved up." }),
      b1: () => set({ toast: "Moved down." }),
      b2: () => set({ toast: "Moved up." }),
      b3: () => set({ toast: "Moved down." }),
      b4: () => set({ toast: "Moved up." }),
      b5: () => set({ toast: "Moved down." }),
      b6: () => set({ toast: "Moved up." }),
      b7: () => set({ toast: "Moved down." }),
      b8: () => set({ toast: "Moved up." }),
      b9: () => set({ toast: "Moved down." }),
      b10: () => set({ toast: "Moved up." }),
      b11: () => set({ toast: "Moved down." }),
      b12: () => set({ s: 1 }),
      b13: () => set({ s: 2 }),
      b14: () => set({ toast: "Not available at Home gym. Switch gym or pick another." }),
      b15: () => set({ s: 1 }),
      b16: () => set({ s: 0, toast: "Added as #7." }),
      b17: () => set({ toast: "Moved up." }),
      b18: () => set({ toast: "Moved down." }),
      b19: () => set({ toast: "Moved up." }),
      b20: () => set({ toast: "Moved down." }),
      b21: () => set({ s: 0 })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
