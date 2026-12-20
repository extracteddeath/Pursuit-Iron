// GENERATED demo logic from HealthDataTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { s: 1, t: [true, true, true, false] }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    return {
      states: ['No app', 'Ask', 'Denied', 'Connected'].map((t, i) => ({ t, ...seg(S.s === i), pick: () => set({ s: i }) })),
      sNone: S.s === 0, sAsk: S.s === 1, sDenied: S.s === 2, sOn: S.s === 3, allow: () => set({ s: 3 }), toAsk: () => set({ s: 1 }), toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }),
      getHc: () => set({ s: 1, toast: 'Opens the Play Store page for Health Connect. Back here, it continues to Ask.' }), openHc: () => set({ toast: 'Opens Health Connect → App permissions → Pursuit Iron.' }), disconnect: () => set({ s: 1, toast: 'Disconnected. 41 read values deleted from this phone; your own entries are kept.' }),
      types: [['Sleep', 'Duration last night · for the Today recovery tile'], ['Resting heart rate', 'Morning value vs your 30-day average'], ['Weight', 'Fills Bodyweight; your manual entries win'], ['Heart rate during workouts', 'Wear OS rest screen only']].map((x, i) => ({ t: x[0], d: x[1], sw: sw(S.t[i]), flip: () => { const a = S.t.slice(); a[i] = !a[i]; set({ t: a }); } })),
      readings: [['Sleep', '7h 45m', 'Pixel Watch'], ['Resting HR', '52 bpm', 'Pixel Watch'], ['Weight', '180.4 lb', 'Withings'], ['Workout HR', 'Off', '—']].map(r => ({ t: r[0], v: r[1], src: r[2] }))
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
