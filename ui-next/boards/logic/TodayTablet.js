// GENERATED demo logic from TodayTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { ready: -1 }; }
  _rv() {
    const S = this.state;
    const done = { bg: 'var(--pc)', fg: 'var(--opc)' }, today = { bg: 'var(--p)', fg: 'var(--op)' }, rest = { bg: 'var(--schh)', fg: 'var(--osv)' };
    return {
      ready: ['Fresh', 'Normal', 'Beat up'].map((t, i) => { const on = S.ready === i; return { t, on: on ? 'true' : 'false', rad: on ? '16px' : '20px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)', pick: () => this.setState({ ready: i }) }; }),
      lifts: [['Back Squat', 'Top set + back-off', '4 × 6–8'], ['Chest-Supported Row', 'Double progression', '3 × 8–12'], ['Incline DB Press', 'Double progression', '3 × 8–12'], ['Romanian Deadlift', 'Linear · pinned', '3 × 8'], ['Cable Lateral Raise', 'Myo-reps · superset A1', '3 × 12–20'], ['Reverse Wrist Curl', 'Superset A2', '3 × 15–20']].map((l, i) => ({ n: i + 1, name: l[0], tag: l[1], dose: l[2] })),
      week: [['M', 'Done', done], ['T', 'Done', done], ['W', 'Rest', rest], ['T', 'Done', done], ['F', 'Done', done], ['S', 'Today', today], ['S', 'Rest', rest]].map(w => ({ d: w[0], s: w[1], ...w[2] }))
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
