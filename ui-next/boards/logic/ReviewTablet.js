// GENERATED demo logic from ReviewTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { keep: [true, true, true, true, false, true, true, true], approved: false }; }
  _rv() {
    const { keep, approved } = this.state;
    const names = ['Back Squat', 'Bench Press', 'Chest-Supported Row', 'Romanian Deadlift', 'Incline DB Press', 'Lat Pulldown', 'Cable Lateral Raise', 'Reverse Wrist Curl'];
    const rows = [
      ['Back', 14, 16, 8], ['Chest', 12, 12, 8], ['Quads', 12, 10, 8], ['Hamstrings', 9, 9, 6], ['Side delts', 12, 12, 8], ['Forearms', 6, 6, 4]
    ];
    const max = 20;
    return {
      approved,
      dose: rows.map(r => {
        const dlt = r[2] - r[1];
        return { m: r[0], a: r[2], w: (r[2] / max * 100) + '%', mev: (r[3] / max * 100) + '%',
          c: dlt > 0 ? 'var(--p)' : (dlt < 0 ? '#C9A35A' : 'var(--ov)'),
          delta: dlt === 0 ? '' : (dlt > 0 ? '+' + dlt : '' + dlt), dc: dlt > 0 ? 'var(--p)' : 'var(--gold)' };
      }),
      lifts: names.map((n, i) => ({
        n, keep: keep[i], p: keep[i] ? 'true' : 'false',
        r: keep[i] ? '12px' : '999px', bg: keep[i] ? 'var(--p)' : 'var(--sch)', fg: keep[i] ? 'var(--op)' : 'var(--osv)', pl: keep[i] ? '10px' : '14px',
        tap: () => { const k = keep.slice(); k[i] = !k[i]; this.setState({ keep: k }); }
      })),
      why: [
        'Squat and bench e1RM rose 4–6% with RIR drifting high: room to express strength.',
        'Overreach week cost reps on 2 of 6 lifts, so a deload precedes the new phase.',
        'Your 2 manual edits (forearm order, pinned RIR on RDL) are kept as written.'
      ],
      alabel: approved ? 'Approved' : 'Approve Block 4',
      abg: approved ? 'var(--pc)' : 'var(--p)', afg: approved ? 'var(--opc)' : 'var(--op)',
      approve: () => this.setState({ approved: true }),
      undo: () => this.setState({ approved: false })
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
