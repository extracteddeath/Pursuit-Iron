// GENERATED demo logic from Motion.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { on: {}, log: false }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sp = [['Fast spatial', '0.6', '800', 'Chips, steppers, the Log morph, switches', 'cubic-bezier(.3,1.9,.45,.9)', 380, 1], ['Default spatial', '0.8', '380', 'Sheets, cards expanding, the set row → active card', 'cubic-bezier(.3,1.45,.5,1)', 560, 1], ['Slow spatial', '0.8', '200', 'Full-screen: Today → logger, list → detail', 'cubic-bezier(.3,1.3,.5,1)', 820, 1], ['Fast effects', '1.0', '3800', 'Colour and opacity on press, ripples', 'linear', 150, 0], ['Default effects', '1.0', '1600', 'Tab indicator colour, chip fill', 'cubic-bezier(.2,0,0,1)', 260, 0], ['Slow effects', '1.0', '800', 'Fades of large surfaces, scrims', 'cubic-bezier(.2,0,0,1)', 450, 0]];
    return {
      springs: sp.map((s, i) => { const on = !!S.on[i]; return { t: s[0], d: s[1], k: s[2], use: s[3], x: on ? 'calc(100% - 19px)' : '3px', r: s[6] ? (on ? '6px' : '999px') : '999px', tf: 'none', op: s[6] ? 1 : (on ? 1 : .25), tr: s[6] ? 'left ' + s[5] + 'ms ' + s[4] + ', border-radius ' + s[5] + 'ms ' + s[4] : 'opacity ' + s[5] + 'ms ' + s[4] + ', left 0ms', go: () => set({ on: { ...S.on, [i]: !on } }) }; }),
      trans: [['Today hero → logger', 'Container transform; Start button is the shared element. Slow spatial.'], ['Exercise name → exercise sheet', 'Name and chevron move into the sheet title. Default spatial; predictive back previews the reverse.'], ['Set row → active card', 'Row expands in place, neighbours shift. Default spatial.'], ['Log → logged', 'Button morphs to a check circle; row tint on effects spring.'], ['Tuned next set', 'Weight digits roll (+5) with a brief tint; no snackbar.'], ['Rest card ↔ pill', 'Collapses to a top pill on scroll; expands on tap.'], ['PR', 'Cookie shape burst behind the number, Long-press-strength haptic, once per lift.'], ['Sheets', 'Spring from bottom, scrim on slow effects; predictive back scales and peeks the logger.']].map((t, i) => ({ n: i + 1, t: t[0], d: t[1] })),
      haps: [['Stepper tick', 'Weight and reps − / +', 'SEGMENT_TICK'], ['Hold to repeat', 'Accelerating ticks', 'SEGMENT_FREQUENT_TICK'], ['Log set', 'On release', 'CONFIRM'], ['Swipe to log', 'Crossing the threshold', 'GESTURE_THRESHOLD_ACTIVATE'], ['Can’t do that', 'e.g. load below the bar', 'REJECT'], ['Switches', 'On / off', 'TOGGLE_ON / OFF'], ['Rest ending', 'Last 3 seconds', 'CLOCK_TICK ×3'], ['Rest over', 'Screen off too', 'Waveform 0-80-60-80'], ['PR', 'Once, after Log', 'LONG_PRESS + heavy click']].map(h => ({ t: h[0], d: h[1], c: h[2] })),
      flipLog: () => set({ log: !S.log }), lw: S.log ? '56px' : '120px', lr: S.log ? '999px' : '18px', lbg: S.log ? 'var(--p)' : 'var(--pc)', lfg: S.log ? 'var(--op)' : 'var(--opc)', ltxt: S.log ? '' : 'Log'
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
