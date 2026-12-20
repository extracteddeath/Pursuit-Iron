// GENERATED demo logic from ImportProgram.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 0, toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const names = ["Share", "Paste", "Preview", "Invalid", "Newer version", "Template"];
    const st = {}; names.forEach((n, i) => st['s' + i] = S.s === i);
    return {
      st, toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      stl: names.map((t, i) => ({ t, on: S.s === i ? 'true' : 'false', bg: S.s === i ? 'var(--os)' : 'transparent', fg: S.s === i ? 'var(--s)' : 'var(--osv)', bd: S.s === i ? 'none' : 'inset 0 0 0 1px var(--ov)', pick: () => set({ s: i, toast: '' }) })),
      a: {
      b0: () => set({ toast: "Code copied." }),
      b1: () => set({ toast: "Opens the share sheet with a readable plan." }),
      b2: () => set({ toast: "Saves a .txt file." }),
      b3: () => set({ s: 2 }),
      b4: () => set({ toast: "Opens the program editor on a copy." }),
      b5: () => set({ toast: "Added to library. Not active yet." })
      }
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
