// GENERATED demo logic from BlockCompare.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const L = (x, i) => ({ ...x, line: i ? '1px solid var(--schh)' : '0' });
    const c = (...v) => v.map(t => ({ t: String(t), fg: 'var(--os)' }));
    return {
      toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      blocks: ['Block 2 · done', 'Block 3 · now', 'Block 4 · draft'].map((t, i) => ({ t: '✓ ' + t, on: 'true', r: '12px', bg: 'var(--p)', fg: 'var(--op)', pick: () => {} })),
      cols: 'minmax(0,1.4fr) repeat(3,minmax(0,1fr))',
      table: [['', 'B2', 'B3', 'B4'], ['Sets / week', 92, 95, 84], ['Days', 5, 5, 4], ['Split', 'ULPPL', 'ULPPL', 'UL'], ['Avg session', '61 min', '63 min', '55 min'], ['Phase', 'Hypertrophy', 'Hypertrophy', 'Strength'], ['Weeks', 6, 6, 4]]
        .map(([k, ...v], i) => L({ k, w: i ? 400 : 800, v: c(...v) }, i)),
      mus: [['Chest', '14 (2)', '16 (2)', '12 (1)'], ['Back', '13 (3)', '13 (3)', '12 (2)'], ['Biceps', '9 (6)', '10 (6)', '8 (5)'], ['Traps', '6', '8 (2)', '6']].map(([k, ...v], i) => L({ k, v: c(...v) }, i)),
      exOn: true, exT: 'Working sets per exercise · B3 → B4',
      exs: [['Bench Press', '4 → 5', '+1', 'var(--p)'], ['Incline DB Press', '3 → 3', '', 'var(--osv)'], ['Seated Cable Row', 'replaced by Chest-Supported Row', '', 'var(--osv)'], ['Cable Fly', '3 → removed', '−3', 'var(--err)'], ['Shrug', 'new · 3', 'new', 'var(--p)']]
        .map(([n, d, tag, fg], i) => L({ n, d, tag, fg }, i)),
      foot: 'Planned numbers from each block\'s first full week. Rest, duration and starting loads carry over unless listed.'
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
