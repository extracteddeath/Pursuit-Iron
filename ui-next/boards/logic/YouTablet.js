// GENERATED demo logic from YouTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  _rv() {
    return {
      stats: [ ['142', 'workouts'], ['38', 'all-time PRs'], ['11 wks', 'streak'] ].map((x, i) => ({ v: x[0], l: x[1], line: i ? '1px solid var(--schh)' : '0' })),
      xp: (() => { const W = 358, x1 = 0.71 * W, y = 6; let d = 'M0,' + y; for (let x = 2; x <= x1; x += 2) d += ' L' + x + ',' + (y + 3 * Math.sin(x / 22 * 2 * Math.PI)).toFixed(2); return { on: d, off: 'M' + (x1 + 8) + ',' + y + ' L' + W + ',' + y }; })(),
      ringOp: 1, achOn: true, achLine: 'Next · 1,000 lb club, 65 lb to go',
      rows: [
        { t:'Bodyweight', v:'180 lb · Thu', href:'Body.dc.html' },
        { t:'Gyms and equipment', v:'Home gym', href:'Gyms.dc.html' },
        { t:'Injury journal', v:'1 active', href:'Injuries.dc.html', fg:'var(--err)' },
        { t:'Tools', v:'Plates, 1RM, RIR', href:'Tools.dc.html' }
      ].map((r, i) => ({ fg:'var(--osv)', ...r, line: i ? '1px solid var(--schh)' : '0' }))
    };
  }
  renderVals() { return { ...this._rv(), deadOn: !!(this.state && this.state.deadMsg), deadMsg: (this.state && this.state.deadMsg) || '', deadHide: () => this.setState({ deadMsg: '' }), dead0: () => this.setState({ deadMsg: 'Shares an image of your profile card: level, strength score and lifetime stats. No weights unless you turn them on.' }), dead1: () => this.setState({ deadMsg: 'Edit name, bodyweight, age and sex. Strength standards update from these.' }),  theme: this.props.dark ? 'dk' : 'lt' }; }
}
