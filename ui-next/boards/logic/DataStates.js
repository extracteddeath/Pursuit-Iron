// GENERATED demo logic from DataStates.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { why: false, stale: false }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    return { whyOn: S.why, why: () => set({ why: !S.why }), staleOp: S.stale ? .6 : 1, staleTxt: S.stale ? 'Recomputing after your correction…' : 'Up to date · from 12 sessions', edit: () => { set({ stale: true }); setTimeout(() => this.setState({ stale: false }), 1800); } };
  }
  renderVals() { return { ...this._rv(), deadOn: !!(this.state && this.state.deadMsg), deadMsg: (this.state && this.state.deadMsg) || '', deadHide: () => this.setState({ deadMsg: '' }), dead0: () => this.setState({ deadMsg: 'Retrying… (in the app this re-runs the build and shows the result here).' }), dead1: () => this.setState({ deadMsg: 'Diagnostics copied: engine version, revision and the refusal code. No personal data.' }),  theme: this.props.dark ? 'dk' : 'lt' }; }
}
