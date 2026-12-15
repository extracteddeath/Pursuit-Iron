// GENERATED demo logic from Plan.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { wk: 4, open: 4, menu: false }; }
  _rv() {
    const wk = this.state.wk;
    const labels = ['W1', 'W2', 'W3', 'W4', 'W5', 'Next'];
    const logged = [5, 5, 5, 5, 4, 0];
    const phases = ['Accumulation · week 1', 'Accumulation · week 2', 'Accumulation · week 3', 'Overreach · week 4', 'Overreach · week 5', 'Block 4 · awaiting your review'];
    const dates = [[9,10,12,13,14],[16,17,19,20,21],[23,24,26,27,28],[30,1,3,4,5],[7,8,10,11,12],[14,15,17,18,19]];
    const names = ['Full Body A', 'Full Body B', 'Full Body C', 'Full Body A', 'Full Body B'];
    const wds = ['Mon', 'Tue', 'Thu', 'Fri', 'Sat'];
    const doses = ['5 lifts · 17 sets · 54 min', '6 lifts · 19 sets · 58 min', '5 lifts · 18 sets · 56 min', '5 lifts · 17 sets · 54 min', '6 lifts · 19 sets · 58 min'];
    const days = wds.map((wd, i) => {
      const done = i < logged[wk], today = wk === 4 && i === 4, next = wk === 5;
      return { wd, dt: dates[wk][i], n: next ? 'Deload · ' + names[i] : names[i], s: next ? 'Drafted, not issued' : doses[i],
        st: today ? 'Today' : (done ? 'Done' : (next ? 'Draft' : 'Planned')),
        bg: today ? 'var(--p)' : (done ? 'var(--pc)' : 'var(--scl)'), fg: today ? 'var(--op)' : (done ? 'var(--opc)' : 'var(--os)'),
        tbg: today ? 'var(--veil2)' : (done ? 'var(--veil)' : 'var(--schh)') };
    });
    const L = { 'Full Body A': [['Back Squat', '3 × 6–8'], ['Bench Press', '4 × 4–6'], ['Lat Pulldown', '3 × 8–12'], ['Seated Leg Curl', '3 × 10–15'], ['Side delt raise', '3 × 12–20']],
      'Full Body B': [['Back Squat', '4 × 6–8'], ['Chest-Supported Row', '3 × 8–12'], ['Incline DB Press', '3 × 8–12'], ['Romanian Deadlift', '3 × 8'], ['Lateral Raise + Wrist Curl', '3 + 3']],
      'Full Body C': [['Bench Press', '4 × 4–6'], ['Lat Pulldown', '3 × 8–12'], ['Leg Press', '3 × 10–15'], ['Seated Leg Curl', '3 × 10–15'], ['Hammer Curl', '3 × 10–15']] };
    return {
      menu: this.state.menu, openMenu: () => this.setState({ menu: true }), closeMenu: () => this.setState({ menu: false }),
      acts: [
        ['Edit program', 'Exercises, order, sets, reps, RIR, rest and progression', 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4', 'DayEditor.dc.html', 'var(--pc)'],
        ['Optimize', 'Re-check this block against your history and goals', 'M4 17l6-6 4 4 6-8', 'Review.dc.html', 'var(--pc)'],
        ['Refresh with the new engine', 'Rebuild unissued weeks; your edits and history stay', 'M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5', 'Review.dc.html', 'var(--pc)'],
        ['Restart block', 'Back to week 1 with today\'s loads', 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5', 'Review.dc.html', 'var(--sch)'],
        ['Duplicate', 'Copy as a new program to change freely', 'M8 8h12v12H8zM4 16V4h12', 'Builder.dc.html', 'var(--sch)'],
        ['New program', 'Start from goal, schedule and split', 'M12 5v14M5 12h14', 'Builder.dc.html', 'var(--tc)'],
        ['All programs', 'Your programs, routines, templates and codes', 'M4 6h16M4 12h16M4 18h10', 'ProgramLibrary.dc.html', 'var(--sch)']
      ].map((a, k) => ({ t: a[0], d: a[1], icon: a[2], href: a[3], tint: a[4], line: k ? '1px solid var(--schh)' : '0' })),
      dose: [['Chest', 12, 4, 8], ['Back', 14, 3, 8], ['Quads', 12, 2, 8], ['Hamstrings', 9, 2, 6], ['Side delts', 12, 0, 8], ['Forearms', 6, 3, 4]].map(r => { const k = wk === 5 ? 0.6 : (wk >= 3 ? 1.08 : 1); const d = Math.round(r[1] * k), c = Math.round(r[2] * k);
        return { m: r[0], d: (d / 24 * 100) + '%', c: (c / 24 * 100) + '%', mev: (r[3] / 24 * 100) + '%', t: d + (c ? ' +' + c : '') }; }),
      phase: phases[wk], days: days.map((d, i) => ({ ...d, open: this.state.open === i, exp: this.state.open === i ? 'true' : 'false', isToday: d.st === 'Today',
        lifts: (L[d.n.replace('Deload · ', '')] || L['Full Body A']).map(x => ({ n: x[0], d: d.n.startsWith('Deload') ? x[1].replace(/(^|\+ )(\d)/g, (m0, pre, n) => pre + String(Math.max(1, Math.round(Number(n) * 0.6)))) : x[1] })),
        toggle: () => this.setState({ open: this.state.open === i ? -1 : i }) })),
      weeks: labels.map((l, i) => ({
        l, sel: i === wk ? 'true' : 'false',
        r: i === wk ? '16px' : '999px', bg: i === wk ? 'var(--p)' : 'var(--sch)', fg: i === wk ? 'var(--op)' : 'var(--os)',
        dots: [0,1,2,3,4].map(j => j < logged[i] ? (i === wk ? 'var(--op)' : 'var(--p)') : (i === wk ? 'var(--veil2)' : 'var(--ov)')),
        pick: () => this.setState({ wk: i })
      }))
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
