// GENERATED demo logic from ProgramTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p);
    const L = (n, sets, lo, hi, rir, rest, prog, pinned) => ({ n, sets, lo, hi, rir, rest, prog, pinned, mine: false });
    this.data = { A: [L('Back Squat', 3, 6, 8, 2, 180, 'Top set + back-off'), L('Bench Press', 4, 4, 6, 2, 180, 'Top set + back-off'), L('Lat Pulldown', 3, 8, 12, 2, 120, 'Double progression'), L('Seated Leg Curl', 3, 10, 15, 1, 90, 'Double progression'), L('Cable Lateral Raise', 3, 12, 20, 1, 75, 'Double progression')],
      B: [L('Back Squat', 4, 6, 8, 2, 180, 'Top set + back-off'), L('Chest-Supported Row', 3, 8, 12, 2, 120, 'Double progression'), L('Incline DB Press', 3, 8, 12, 2, 120, 'Double progression'), L('Romanian Deadlift', 3, 8, 8, 2, 150, 'Linear LP', true), L('Cable Lateral Raise', 3, 12, 20, 1, 75, 'Double progression'), L('Reverse Wrist Curl', 3, 15, 20, 2, 75, 'Double progression')],
      C: [L('Bench Press', 4, 4, 6, 2, 180, 'Top set + back-off'), L('Lat Pulldown', 3, 8, 12, 2, 120, 'Double progression'), L('Leg Press', 3, 10, 15, 2, 120, 'Double progression'), L('Seated Leg Curl', 3, 10, 15, 1, 90, 'Double progression'), L('Hammer Curl', 3, 10, 15, 1, 75, 'Double progression')] };
    this.data.B[3].mine = true;
    this.hist = []; this.state = { day: 'B', open: 0, block: 3, cmp: false, saved: false, rev: 0 }; }
  edit(fn) { this.hist.push(JSON.stringify(this.data)); fn(); this.setState({ rev: this.state.rev + 1, saved: false }); }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const list = this.data[S.day];
    const fmt = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    const est = list.reduce((a, l) => a + l.sets * (l.rest + 45), 0) / 60;
    const methods = ['Double progression', 'Dynamic double', 'Rep ladder', 'Linear LP', 'Wave loading', 'e1RM autoregulation'];
    const notes = { 'Double progression': 'Build reps to the top of the range on every set, then raise the load.', 'Dynamic double': 'Each set progresses from its own previous result.', 'Rep ladder': 'Build reps in steps before adding load.', 'Linear LP': 'Add load as successful sessions accumulate.', 'Wave loading': 'Vary load and reps across the block.', 'e1RM autoregulation': 'Set loads from estimated strength.', 'Top set + back-off': 'One heavy top set, then back-offs at −10%.' };
    const draft = S.block === 4;
    return {
      blocks: [[3, 'Block 3 · current'], [4, 'Block 4 · draft']].map(([k, t]) => ({ t, ...chip(S.block === k), pick: () => set({ block: k }) })),
      cmp: S.cmp, cmpOn: S.cmp ? 'true' : 'false', cmpBg: S.cmp ? 'var(--p)' : 'transparent', cmpFg: S.cmp ? 'var(--op)' : 'var(--p)', toggleCmp: () => set({ cmp: !S.cmp }),
      cmpRows: [['Back', 14, 16], ['Chest', 12, 12], ['Quads', 12, 10], ['Hamstrings', 9, 9], ['Side delts', 12, 12], ['Forearms', 6, 6]].map(r => ({ m: r[0], a: r[1], b: r[2], fg: r[2] > r[1] ? 'var(--p)' : (r[2] < r[1] ? 'var(--gold)' : 'var(--os)') })),
      days: ['A', 'B', 'C'].map(d => ({ t: 'Full Body ' + d, ...seg(S.day === d), pick: () => set({ day: d, open: -1 }) })),
      daySum: list.length + ' exercises · ' + list.reduce((a, l) => a + l.sets, 0) + ' sets · ~' + Math.round(est) + ' min' + (draft ? ' · Block 4 draft' : ''),
      lifts: list.map((l, i) => {
        const open = S.open === i;
        const st = (lab, key, d, min, max, show) => ({ l: lab, v: show ? show(l[key]) : l[key],
          dn: () => this.edit(() => { l[key] = Math.max(min, l[key] - d); if (key === 'lo') l.lo = Math.min(l.lo, l.hi); l.mine = true; }),
          upb: () => this.edit(() => { l[key] = Math.min(max, l[key] + d); if (key === 'hi') l.hi = Math.max(l.hi, l.lo); if (key === 'lo') l.hi = Math.max(l.hi, l.lo); l.mine = true; }) });
        return { n: l.n, mine: l.mine, open, exp: open ? 'true' : 'false', bg: open ? 'var(--sc)' : 'var(--scl)',
          sum: l.sets + ' × ' + (l.lo === l.hi ? l.lo : l.lo + '–' + l.hi) + ' · RIR ' + l.rir + ' · rest ' + fmt(l.rest) + ' · ' + (l.pinned ? 'Pinned' : 'Auto') + ' · ' + l.prog,
          toggle: () => set({ open: open ? -1 : i }),
          up: () => i > 0 && this.edit(() => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; this.state.open = i - 1; }),
          down: () => i < list.length - 1 && this.edit(() => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; this.state.open = i + 1; }),
          upFg: i ? 'var(--os)' : 'var(--ol)', dnFg: i < list.length - 1 ? 'var(--os)' : 'var(--ol)',
          steps: [st('Sets', 'sets', 1, 1, 8), st('Reps low', 'lo', 1, 1, 30), st('Reps high', 'hi', 1, 1, 30), st('RIR', 'rir', 1, 0, 5), st('Rest', 'rest', 15, 30, 300, fmt)],
          progs: [{ t: 'Auto', ...chip(!l.pinned), pick: () => this.edit(() => { l.pinned = false; l.mine = true; }) }].concat(methods.map(m => ({ t: m, ...chip(l.pinned && l.prog === m), pick: () => this.edit(() => { l.pinned = true; l.prog = m; l.mine = true; }) }))),
          progNote: (l.pinned ? 'Pinned by you: the engine keeps this method. ' : 'Auto: the engine picks the method and may change it between blocks. Currently ' + l.prog + '. ') + notes[l.prog],
          reset: () => this.edit(() => { l.mine = false; l.pinned = false; }) };
      }),
      undo: () => { if (!this.hist.length) return; this.data = JSON.parse(this.hist.pop()); set({ rev: S.rev + 1 }); }, undoFg: this.hist.length ? 'var(--p)' : 'var(--ol)',
      save: () => set({ saved: true }), saveLbl: S.saved ? 'Saved · applies from next session' : (this.hist.length ? 'Review ' + this.hist.length + (this.hist.length === 1 ? ' change' : ' changes') : 'No changes'),
      saveBg: S.saved ? 'var(--pc)' : (this.hist.length ? 'var(--p)' : 'var(--sch)'), saveFg: S.saved ? 'var(--opc)' : (this.hist.length ? 'var(--op)' : 'var(--ol)')
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
