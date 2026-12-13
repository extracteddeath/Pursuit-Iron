// GENERATED demo logic from Surfaces.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { t0: Date.now(), len: 150, logged: false, now: Date.now() }; }
  componentDidMount(){ this._i = setInterval(() => this.setState({ now: Date.now() }), 1000); }
  componentWillUnmount(){ clearInterval(this._i); }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    let left = Math.max(0, S.len - Math.floor(((S.now || Date.now()) - S.t0) / 1000));
    if (left === 0 && !S.logged) left = 0;
    const f = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    const pct = left / S.len;
    return {
      restLong: left ? f(left) : 'Go', restShort: left ? f(left) : 'Go', restPct: (pct * 100).toFixed(1) + '%', ringOff: (565.5 * (1 - pct)).toFixed(1),
      add15: () => set({ len: S.len + 15 }), skip: () => set({ len: Math.floor((Date.now() - S.t0) / 1000) }),
      logIt: () => set({ logged: true, t0: Date.now(), len: 150 }), logLbl: S.logged ? 'Logged ✓' : 'Log set'
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
