// GENERATED demo logic from InjuriesTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { items: [
      { t: 'Left knee · mild', when: 'Since Dec 12', d: 'Felt on the bottom of back squats. Squat days run 20% lighter and lunges are swapped out until you say it feels fine.', prot: ['Squat −20%', 'No lunges', '2 sessions so far'], open: true },
      { t: 'Right elbow · moderate', when: 'Oct 3 – Oct 21', d: '', prot: [], open: false },
      { t: 'Low back · mild', when: 'Aug 14 – Aug 19', d: '', prot: [], open: false } ] }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const flip = (i) => () => { const a = S.items.map(x => ({ ...x })); a[i].open = !a[i].open; if (a[i].open && !a[i].d) { a[i].d = 'Reopened today. Protection from last time is back on; change it if this is different.'; a[i].prot = ['Previous protection']; a[i].when = 'Reopened today'; } set({ items: a }); };
    const act = S.items.map((x, i) => ({ ...x, i })).filter(x => x.open), res = S.items.map((x, i) => ({ ...x, i })).filter(x => !x.open);
    return {
      noneActive: act.length === 0,
      active: act.map(x => ({ t: x.t, when: x.when, d: x.d, prot: x.prot, resolve: flip(x.i) })),
      resolved: res.map(x => ({ t: x.t, d: x.when === 'Since Dec 12' ? 'Resolved today' : x.when, reopen: flip(x.i) }))
    };
  }
  renderVals() { return { ...this._rv(), deadOn: !!(this.state && this.state.deadMsg), deadMsg: (this.state && this.state.deadMsg) || '', deadHide: () => this.setState({ deadMsg: '' }), dead0: () => this.setState({ deadMsg: 'Choose: lighter loads, avoid painful lifts, or skip the area. Applies until you mark it fine.' }),  theme: this.props.dark ? 'dk' : 'lt' }; }
}
