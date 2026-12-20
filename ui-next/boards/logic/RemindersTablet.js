// GENERATED demo logic from RemindersTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { perm: false, train: true, time: 2, o: [true, true, true], alert: 0 }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const times = ['6:00 AM', '12:00 PM', '6:00 PM', '8:00 PM'];
    return {
      needPerm: !S.perm, allow: () => set({ perm: true }),
      train: sw(S.train), trainOn: S.train, flipTrain: () => set({ train: !S.train }),
      trainSub: S.train ? 'Mon, Tue, Thu, Fri, Sat at ' + times[S.time] : 'Off',
      times: times.map((t, i) => ({ t, ...chip(S.time === i), pick: () => set({ time: i }) })),
      toggles: [['Missed session nudge', 'Next morning, with skip or move options'], ['Block review', 'When Coach has a block ready for you'], ['Backup reminder', 'Weekly, if nothing was backed up']]
        .map((x, i) => ({ t: x[0], d: x[1], sw: sw(S.o[i]), flip: () => { const a = S.o.slice(); a[i] = !a[i]; set({ o: a }); } })),
      alerts: ['Sound + vibrate', 'Vibrate', 'Silent'].map((t, i) => ({ t, ...seg(S.alert === i), pick: () => set({ alert: i }) }))
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
