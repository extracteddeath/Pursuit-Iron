// GENERATED demo logic from OptimizeRefresh.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Choose", "Optimize review", "Refresh review", "Applied", "Restart", "Stale"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ s: 1 }),
      b1: () => set({ s: 2 }),
      b2: () => set({ s: 4 }),
      b3: () => set({ toast: "Copy added to library." }),
      b4: () => set({ s: 3 }),
      b5: () => set({ s: 0 }),
      b6: () => set({ s: 3 }),
      b7: () => set({ s: 0 }),
      b8: () => set({ s: 0 }),
      b9: () => set({ toast: "Restarted. The old cycle is in Library \u2192 Archived." }),
      b10: () => set({ s: 0 }),
      b11: () => set({ s: 1 })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
