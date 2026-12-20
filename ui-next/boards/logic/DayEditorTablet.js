// GENERATED demo logic from DayEditorTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Day", "Exercise", "Saved", "Undo blocked", "Unsaved", "Conflict", "Save failed"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ s: 1 }),
      b1: () => set({ s: 1 }),
      b2: () => set({ s: 1 }),
      b3: () => set({ s: 1 }),
      b4: () => set({ s: 1 }),
      b5: () => set({ toast: "Opens exercise search for this day." }),
      b6: () => set({ toast: "Pick two exercises to pair." }),
      b7: () => set({ s: 4 }),
      b8: () => set({ s: 2 }),
      b9: () => set({ toast: "Opens ranked alternatives." }),
      b10: () => set({ toast: "Pick a day." }),
      b11: () => set({ s: 3 }),
      b12: () => set({ toast: "Targets returned to automatic." }),
      b13: () => set({ s: 0, toast: "All 3 changes undone." }),
      b14: () => set({ s: 0 }),
      b15: () => set({ s: 0 }),
      b16: () => set({ s: 2 })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
