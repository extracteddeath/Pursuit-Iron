// GENERATED demo logic from PlanTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { wk: 4, day: 4 }; }
  _rv() {
    const S = this.state, wk = S.wk, set = (o) => this.setState(o);
    const labels = ['W1', 'W2', 'W3', 'W4', 'W5', 'Next'], logged = [5, 5, 5, 5, 4, 0];
    const phases = ['Accumulation · week 1', 'Accumulation · week 2', 'Accumulation · week 3', 'Overreach · week 4', 'Overreach · week 5', 'Block 4 · deload, awaiting your review'];
    const dates = [[9,10,12,13,14],[16,17,19,20,21],[23,24,26,27,28],[30,1,3,4,5],[7,8,10,11,12],[14,15,17,18,19]];
    const names = ['Full Body A', 'Full Body B', 'Full Body C', 'Full Body A', 'Full Body B'], wds = ['Mon', 'Tue', 'Thu', 'Fri', 'Sat'];
    const L = { 'Full Body A': [['Back Squat', '3 × 6–8'], ['Bench Press', '4 × 4–6'], ['Lat Pulldown', '3 × 8–12'], ['Seated Leg Curl', '3 × 10–15'], ['Cable Lateral Raise', '3 × 12–20']],
      'Full Body B': [['Back Squat', '4 × 6–8'], ['Chest-Supported Row', '3 × 8–12'], ['Incline DB Press', '3 × 8–12'], ['Romanian Deadlift', '3 × 8'], ['Lateral Raise + Wrist Curl', '3 + 3']],
      'Full Body C': [['Bench Press', '4 × 4–6'], ['Lat Pulldown', '3 × 8–12'], ['Leg Press', '3 × 10–15'], ['Seated Leg Curl', '3 × 10–15'], ['Hammer Curl', '3 × 10–15']] };
    const sets = { 'Full Body A': 17, 'Full Body B': 19, 'Full Body C': 18 }, mins = { 'Full Body A': 54, 'Full Body B': 58, 'Full Body C': 56 };
    const next = wk === 5;
    const days = wds.map((wd, i) => { const n = names[i], done = i < logged[wk], today = wk === 4 && i === 4, on = S.day === i;
      const lifts = L[n].map((x, k) => ({ i: k + 1, n: x[0], d: next ? x[1].replace(/(^|\+ )(\d)/g, (m0, p, v) => p + Math.max(1, Math.round(v * 0.6))) : x[1] }));
      return { wd, dt: dates[wk][i], n: (next ? 'Deload · ' : '') + n, s: next ? 'Drafted, not issued' : L[n].reduce((a, x) => a + (x[0].includes(' + ') ? 2 : 1), 0) + ' lifts · ' + sets[n] + ' sets · ' + mins[n] + ' min',
        st: today ? 'Today' : (done ? 'Done' : (next ? 'Draft' : 'Planned')), today, lifts, on: on ? 'true' : 'false',
        r: on ? '20px' : '24px', ring: on ? 'inset 0 0 0 2px var(--p)' : 'none',
        bg: today ? 'var(--p)' : (done ? 'var(--pc)' : 'var(--scl)'), fg: today ? 'var(--op)' : (done ? 'var(--opc)' : 'var(--os)'), tbg: today ? 'var(--veil2)' : (done ? 'var(--veil)' : 'var(--schh)'),
        pick: () => set({ day: i }) }; });
    const k = wk === 5 ? 0.6 : (wk >= 3 ? 1.08 : 1);
    return {
      phase: phases[wk], days, sel: days[S.day],
      weeks: labels.map((l, i) => ({ l, sel: i === wk ? 'true' : 'false', r: i === wk ? '18px' : '999px', bg: i === wk ? 'var(--p)' : 'var(--sch)', fg: i === wk ? 'var(--op)' : 'var(--os)',
        dots: [0,1,2,3,4].map(j => j < logged[i] ? (i === wk ? 'var(--op)' : 'var(--p)') : (i === wk ? 'var(--veil2)' : 'var(--ov)')), pick: () => set({ wk: i }) })),
      dose: [['Chest', 12, 4, 8], ['Back', 14, 3, 8], ['Quads', 12, 2, 8], ['Hamstrings', 9, 2, 6], ['Side delts', 12, 0, 8], ['Forearms', 6, 3, 4]].map(r => { const d = Math.round(r[1] * k), c = Math.round(r[2] * k);
        return { m: r[0], d: (d / 24 * 100) + '%', c: (c / 24 * 100) + '%', mev: (r[3] / 24 * 100) + '%', t: d + (c ? ' +' + c : '') }; })
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
