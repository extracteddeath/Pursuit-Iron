// GENERATED demo logic from CoachModes.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Active", "Paused", "Fixed", "Preferences", "Migrated"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ s: 3 }),
      b1: () => set({ s: 1 }),
      b2: () => set({ s: 0, toast: "Resumed. Next review after Thursday." }),
      b3: () => set({ toast: "Converts to continuous from the next block, with a review." }),
      b4: () => set({ toast: "Goal changes can't apply mid-block; focus can, from Monday. Review shown first." }),
      b5: () => set({ toast: "2 queued changes removed." }),
      b6: () => set({ s: 0 }),
      b7: () => set({ s: 1 })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
