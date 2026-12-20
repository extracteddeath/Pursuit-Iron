// GENERATED demo logic from SearchTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { q: '', scope: 'All', help: 1 }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const idx = [
      ['Exercises', 'Back Squat', 'Quads · glutes · e1RM 304', 'SQ', 'Exercises.dc.html'], ['Exercises', 'Bench Press', 'Chest · triceps · e1RM 232', 'BP', 'Exercises.dc.html'],
      ['Exercises', 'Incline DB Press', 'Upper chest · stalled 3 sessions', 'IP', 'Exercises.dc.html'], ['Exercises', 'Romanian Deadlift', 'Hamstrings · e1RM 279', 'RD', 'Exercises.dc.html'],
      ['Exercises', 'Cable Lateral Raise', 'Side delts · myo-reps', 'LR', 'Exercises.dc.html'], ['Exercises', 'Hammer Curl', 'Brachialis · biceps', 'HC', 'Exercises.dc.html'],
      ['History', 'Full Body A · Dec 11', '2 PRs · squat e1RM 304', 'Fr', 'Session.dc.html'], ['History', 'Full Body C · Dec 10', '1 PR · bench', 'Th', 'Session.dc.html'], ['History', 'Full Body B · Dec 8', '19 sets · 61 min', 'Tu', 'Session.dc.html'],
      ['Settings', 'Units and rounding', 'lb · plate steps', 'ST', 'Gyms.dc.html'], ['Settings', 'Gyms and equipment', 'Plates, bars, machines A/B', 'GY', 'Gyms.dc.html'], ['Settings', 'Reminders', 'Training days, rest alerts, backup', 'RM', 'Reminders.dc.html'],
      ['Settings', 'Backup and restore', 'Encrypted backup, CSV', 'DB', 'Data.dc.html'], ['Settings', 'Auto Coach permissions', 'Volume, deload, exercises, phase', 'AC', 'Coach.dc.html'], ['Settings', 'Theme', 'Palette · light, dark or follow system', 'TH', 'Themes.dc.html'],
      ['Screens', 'Plate calculator', 'Tools', 'PL', 'Tools.dc.html'], ['Screens', '1RM calculator', 'Tools', '1R', 'Tools.dc.html'], ['Screens', 'Program editor', 'SekuFit Cycle', 'PE', 'Program.dc.html'], ['Screens', 'Injury journal', '1 active', 'IJ', 'Injuries.dc.html'], ['Screens', 'Strength standards', 'You', 'SS', 'You.dc.html']
    ];
    const tints = { Exercises: ['var(--pc)', 'var(--opc)'], History: ['var(--tc)', 'var(--otc)'], Settings: ['var(--sch)', 'var(--os)'], Screens: ['var(--sch)', 'var(--os)'] };
    const q = S.q.trim().toLowerCase();
    const syn = { chest: 'bench incline', back: 'row pulldown deadlift', legs: 'squat deadlift', quads: 'squat', units: 'units', kg: 'units', plates: 'plate', delts: 'lateral', biceps: 'curl' };
    const terms = q ? (q + ' ' + (syn[q] || '')).split(/\s+/).filter(Boolean) : [];
    const hit = (x) => !q || terms.some(t => (x[1] + ' ' + x[2]).toLowerCase().includes(t));
    const scope = S.scope === 'Help' ? null : S.scope;
    const found = idx.filter(x => (scope === 'All' || x[0] === scope) && hit(x));
    const groupsOrder = ['Exercises', 'History', 'Settings', 'Screens'];
    const helpAll = [['How does Auto Coach decide changes?', 'It compares the workouts you completed with what was planned: sets done, effort (RIR) against target, PRs and hard misses. A change is only proposed at a block boundary, and nothing applies until you review it.'],
      ['What happens when I skip a workout?', 'It is dropped and counts as passed for the week. Progression, volume and streaks ignore it, and nothing is doubled up later.'],
      ['Why is a weight marked “can’t be loaded”?', 'Every load is checked against the plates, bars and dumbbells in your active gym. Tap one of the two nearest weights to use it.'],
      ['What do direct and credited sets mean?', 'Direct sets train a muscle on purpose. Credited sets are partial work from other lifts, like front delts during bench press. Both count, but they are shown separately.'],
      ['Is my data stored anywhere else?', 'No. Everything stays on this device. Encrypted backups go wherever you save them.']];
    const help = helpAll.filter(h => !q || terms.some(t => (h[0] + ' ' + h[1]).toLowerCase().includes(t)));
    const showHelp = (S.scope === 'All' || S.scope === 'Help') && help.length > 0;
    return {
      q: S.q, hasQ: !!q, noQ: !q, search: (e) => set({ q: e.target.value }), clear: () => set({ q: '' }),
      scopes: ['All', 'Exercises', 'History', 'Settings', 'Help'].map(t => ({ t, ...chip(S.scope === t), pick: () => set({ scope: t }) })),
      recent: ['incline', 'plates', 'Dec 11'].map(t => ({ t, go: () => set({ q: t }) })),
      none: !!q && found.length === 0 && !showHelp,
      groups: (S.scope === 'Help' || !q ? [] : groupsOrder.map(g => ({ t: g, items: found.filter(x => x[0] === g).slice(0, 5).map(x => ({ t: x[1], d: x[2], ic: x[3], href: x[4], tint: tints[g][0], tfg: tints[g][1] })) })).filter(g => g.items.length)),
      showHelp, help: help.map((h, i) => ({ t: h[0], a: h[1], open: S.help === i, exp: S.help === i ? 'true' : 'false', rot: S.help === i ? 'rotate(180deg)' : 'none', line: '0', toggle: () => set({ help: S.help === i ? -1 : i }) }))
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
