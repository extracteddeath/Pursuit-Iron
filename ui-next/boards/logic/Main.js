// GENERATED demo logic from Main.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { ready: -1, open: true, menu: false, len: 0, day: 'B', skipped: false, snack: null }; }
  componentDidMount() { this.t = setInterval(() => { if (this.state.snack && Date.now() - this.state.snack.at > 6000) this.setState({ snack: null }); }, 1000); }
  componentWillUnmount() { clearInterval(this.t); }
  _rv() {
    const st = this.state, set = (o) => this.setState(o);
    const done = { bg:'var(--pc)', fg:'var(--opc)' }, today = { bg:'var(--p)', fg:'var(--op)' }, rest = { bg:'var(--schh)', fg:'var(--osv)' }, skip = { bg:'var(--sch)', fg:'var(--osv)' };
    const B = [['Back Squat', 'Top set + back-off', 4, '6–8'], ['Chest-Supported Row', 'Double progression', 3, '8–12'], ['Incline DB Press', 'Double progression', 3, '8–12'], ['Romanian Deadlift', 'Linear', 3, '8'], ['Cable Lateral Raise', 'Myo-reps on last set · superset A1', 3, '12–20'], ['Reverse Wrist Curl', 'Extension · superset A2', 3, '15–20']];
    const Cc = [['Bench Press', 'Top set + back-off', 4, '4–6'], ['Lat Pulldown', 'Double progression', 3, '8–12'], ['Leg Press', 'Double progression', 3, '10–15'], ['Seated Leg Curl', 'Double progression', 3, '10–15'], ['Hammer Curl', 'Double progression', 3, '10–15']];
    const base = st.day === 'B' ? B : Cc;
    const cuts = { 0: null, 45: [4, 3, 3, 3, 2, 0], 30: [3, 3, 3, 2, 0, 0], 20: [2, 2, 2, 0, 0, 0] };
    const cut = cuts[st.len];
    const lifts = base.map((l, i) => ({ name: l[0], tag: l[1], sets: cut ? Math.min(l[2], cut[i] ?? 0) : l[2], reps: l[3] })).filter(l => l.sets > 0);
    const nSets = lifts.reduce((a, l) => a + l.sets, 0);
    const mins = st.len || (st.day === 'B' ? 58 : 54);
    const lensT = [[0, 'Full'], [45, '45 m'], [30, '30 m'], [20, '20 m']];
    return {
      open: st.open, openStr: st.open ? 'true' : 'false', chev: st.open ? 'rotate(180deg)' : 'rotate(0deg)', toggle: () => set({ open: !st.open }),
      ready: [['Fresh', 'slept well'], ['Normal', 'as usual'], ['Beat up', 'sore or tired']].map((x, i) => { const on = st.ready === i; return { t: x[0], d: x[1], on: on ? 'true' : 'false', rad: on ? '16px' : '20px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)', pick: () => set({ ready: i }) }; }),
      readyNote: ['Logged. Today runs as planned; a strong top set can still earn a load bump.', 'Logged. Today runs as planned.', 'Logged. Planned sets stay as written. If your first sets run well short of target, the logger suggests dropping a back-off set, and you choose.'][st.ready] || '',
      active: !st.skipped, skipped: st.skipped,
      over: st.skipped ? 'Today · skipped, counts as passed' : 'SekuFit Cycle · Week 5 of 5 · Overreach' + (st.day === 'C' ? ' · swapped' : ''),
      title: st.skipped ? 'Rest, then Block 4' : (st.day === 'B' ? 'Full Body B' : 'Full Body C'),
      dose: st.skipped ? 'Next: Deload · Full Body A · Monday' : lifts.length + ' exercises · ' + nSets + ' working sets · ~' + mins + ' min' + (st.len ? ' · shortened' : ''),
      planT: st.skipped ? 'Block 4 is drafted.' : (st.day === 'B' ? 'Squat +5 lb to 245.' : 'Bench 4–6 at 215.'),
      planD: st.skipped ? 'Approve it before Monday so the deload starts on time.' : (st.day === 'B' ? 'You hit the top of 6–8 at 2 RIR last week.' : 'Pulled forward from Monday; Full Body B takes its place.'),
      nLifts: lifts.length,
      lifts: lifts.map((l, i) => ({ n: i + 1, name: l.name, tag: l.tag, dose: l.sets + ' × ' + l.reps })),
      week: [
        { d:'M', s:'Done', ...done }, { d:'T', s:'Done', ...done }, { d:'W', s:'Rest', ...rest },
        { d:'T', s:'Done', ...done }, { d:'F', s:'Done', ...done }, st.skipped ? { d:'S', s:'Skipped', ...skip } : { d:'S', s:'Today', ...today }, { d:'S', s:'Rest', ...rest }
      ],
      menu: st.menu, openMenu: () => set({ menu: true }), closeMenu: () => set({ menu: false }),
      lens: lensT.map(([v, t]) => ({ t, on: st.len === v ? 'true' : 'false', bg: st.len === v ? 'var(--p)' : 'transparent', fg: st.len === v ? 'var(--op)' : 'var(--os)', pick: () => set({ len: v }) })),
      swaps: [['B', 'Full Body B', 'Today as planned · 6 lifts'], ['C', 'Full Body C instead', 'Pull Monday forward · B moves to Monday']].map(([k, t, d]) => ({ t, d, on: st.day === k ? 'true' : 'false',
        r: st.day === k ? '16px' : '20px', bg: st.day === k ? 'var(--p)' : 'var(--s)', fg: st.day === k ? 'var(--op)' : 'var(--os)', pick: () => set({ day: k }) })),
      skip: () => set({ skipped: true, menu: false, snack: { at: Date.now() } }),
      snack: !!st.snack, snackMsg: (st.day === 'B' ? 'Full Body B' : 'Full Body C') + ' skipped · counts as passed', undo: () => set({ skipped: false, snack: null })
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
