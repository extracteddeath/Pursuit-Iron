// GENERATED demo logic from YouTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  _rv() {
    const bw = 180;
    const lifts = [['Squat', 304], ['Bench', 232], ['Deadlift', 474]];
    const lvl = (x, n) => { const t = { Squat: [1.25, 1.5, 2.25, 2.75], Bench: [.75, 1, 1.5, 2], Deadlift: [1.5, 2, 2.5, 3] }[n]; const L = ['Beginner', 'Novice', 'Intermediate', 'Advanced', 'Elite']; return L[t.filter(v => x >= v).length]; };
    return {
      stats: [ { v:'142', l:'workouts logged' }, { v:'2,431', l:'working sets' }, { v:'11 wks', l:'current streak' }, { v:'38', l:'all-time PRs' } ],
      std: lifts.map(l => { const x = l[1] / bw; return { n: l[0], x: x.toFixed(2) + '×', lvl: lvl(x, l[0]) }; }),
      xp: (() => { const W = 358, x1 = 0.71 * W, y = 6; let d = 'M0,' + y; for (let x = 2; x <= x1; x += 2) d += ' L' + x + ',' + (y + 3 * Math.sin(x / 22 * 2 * Math.PI)).toFixed(2); return { on: d, off: 'M' + (x1 + 8) + ',' + y + ' L' + W + ',' + y }; })(),
      ach: [['100', 'workouts milestone, Oct 30', 1], ['11 wk', 'longest streak, still going', 1], ['300', 'first 300 lb squat e1RM', 1], ['935', '1,000 lb club · 65 to go', 0]].map(a => ({ v: a[0], t: a[1], bg: a[2] ? 'var(--pc)' : 'var(--sch)', fg: a[2] ? 'var(--opc)' : 'var(--os)' })),
      rows: [
        { t:'Gyms and equipment', d:'Home gym active · plates to 645 lb', a:'Switch', ic:'GY', tint:'var(--tc)', href:'Gyms.dc.html', line:'0' },
        { t:'Bodyweight', d:'180 lb · weighed Thursday', a:'Log', ic:'BW', tint:'var(--pc)', href:'Progress.dc.html', line:'1px solid var(--schh)' },
        { t:'Injury journal', d:'1 active · left knee, mild', a:'Open', ic:'IJ', tint:'var(--ec)', href:'Injuries.dc.html', line:'1px solid var(--schh)' },
        { t:'Tools', d:'Plates, 1RM and RIR load calculators', a:'Open', ic:'TL', tint:'var(--sch)', href:'Tools.dc.html', line:'1px solid var(--schh)' },
        { t:'All settings', d:'Units, timer, coach, backup', a:'Open', ic:'ST', tint:'var(--sch)', href:'Settings.dc.html', line:'1px solid var(--schh)' }
      ].map((r, i, a) => ({ ...r, rad: i === 0 ? '24px 24px 8px 8px' : (i === a.length - 1 ? '8px 8px 24px 24px' : '8px') }))
    };
  }
  renderVals() { return { ...this._rv(), deadOn: !!(this.state && this.state.deadMsg), deadMsg: (this.state && this.state.deadMsg) || '', deadHide: () => this.setState({ deadMsg: '' }), dead0: () => this.setState({ deadMsg: 'Shares an image of your profile card: level, strength score and lifetime stats. No weights unless you turn them on.' }), dead1: () => this.setState({ deadMsg: 'Edit name, bodyweight, age and sex. Strength standards update from these.' }),  theme: this.props.dark ? 'dk' : 'lt' }; }
}
