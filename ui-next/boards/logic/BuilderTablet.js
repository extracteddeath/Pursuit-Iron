// GENERATED demo logic from BuilderTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { step: 0, goal: 0, exp: 1, days: 5, len: 60, split: 0, mus: { Lats: 1, Forearms: 1, Neck: 2 } }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sel = (on) => ({ r: on ? '16px' : '28px', bg: on ? 'var(--p)' : 'var(--scl)', fg: on ? 'var(--op)' : 'var(--os)', on: on ? 'true' : 'false' });
    const pill = (on) => ({ r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)', on: on ? 'true' : 'false' });
    const muscles = ['Chest', 'Lats', 'Upper back', 'Side delts', 'Rear delts', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Forearms', 'Abs', 'Neck'];
    const focusCount = Object.values(S.mus).filter(v => v === 1).length;
    const revRows = [['Chest', 12], ['Lats', 12], ['Upper back', 10], ['Quads', 12], ['Hamstrings', 9], ['Side delts', 12], ['Forearms', 9], ['Neck', 0]];
    return {
      sT: S.step === 0, s0: S.step === 1, s1: S.step === 2, s2: S.step === 3, s3: S.step === 4, s4: S.step === 5, notLast: S.step < 5,
      kinds: [['Fixed program', 'One block that repeats. You change it when you want to.'], ['Cycle', 'Blocks in phases, e.g. hypertrophy → strength → peak, with deloads.'], ['Auto Coach', 'Continuous training. Each block is drafted from your results; you approve every change.']]
        .map((k, i) => ({ t: k[0], d: k[1], ...sel((S.kind ?? 1) === i), pick: () => set({ kind: i }) })),
      stepTxt: (S.step + 1) + ' of 6',
      bars: [0, 1, 2, 3, 4, 5].map(i => i <= S.step ? 'var(--p)' : 'var(--schh)'),
      back: () => S.step > 0 && set({ step: S.step - 1 }), backFg: S.step > 0 ? 'var(--p)' : 'var(--ol)',
      next: () => set({ step: Math.min(5, S.step + 1) }),
      goals: [['Hypertrophy', 'Build muscle. Moderate reps, volume drives progress.'], ['Strength', 'Get stronger on the big lifts. Heavier top sets, lower reps.'], ['Powerbuilding', 'Both: strength blocks around hypertrophy work.']]
        .map((g, i) => ({ t: g[0], d: g[1], ...sel(S.goal === i), pick: () => set({ goal: i }) })),
      exp: ['New', 'Intermediate', 'Advanced'].map((t, i) => ({ t, on: S.exp === i ? 'true' : 'false', bg: S.exp === i ? 'var(--s)' : 'transparent', pick: () => set({ exp: i }) })),
      days: [3, 4, 5, 6].map((d, i) => { const on = S.days === d; return { t: d, on: on ? 'true' : 'false', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)',
        r: on ? '16px' : (i === 0 ? '28px 8px 8px 28px' : i === 3 ? '8px 28px 28px 8px' : '8px'), pick: () => set({ days: d }) }; }),
      lens: [20, 40, 60, 90, 120].map(m => ({ t: m + ' min', ...pill(S.len === m), pick: () => set({ len: m }) })),
      splits: [
        ['Full body', 'Every muscle 2–3× a week. Best frequency for ' + S.days + ' days at your goal.', true],
        ['Upper / Lower', 'Fewer exercises per day, more time per muscle.', false],
        ['Upper / Lower / Push / Pull / Legs', 'High weekly volume; longer sessions.', false],
        ['Push / Pull / Legs', 'Classic, but legs get one day in a 5-day week.', false]
      ].map((s, i) => ({ t: s[0], d: s[1], rec: s[2], ...sel(S.split === i), pick: () => set({ split: i }) })),
      musc: muscles.map(t => { const v = S.mus[t] || 0;
        return { t, stLbl: ['normal', 'focus', 'reduce'][v], icon: ['', '+ ', '− '][v],
          r: v === 1 ? '12px' : '999px', bg: v === 1 ? 'var(--p)' : (v === 2 ? 'var(--tc)' : 'var(--sch)'), fg: v === 1 ? 'var(--op)' : (v === 2 ? 'var(--otc)' : 'var(--os)'),
          tap: () => set({ mus: { ...S.mus, [t]: (v + 1) % 3 } }) }; }),
      sum: [{ v: S.days + '×', l: 'per week' }, { v: '~' + Math.min(S.len, 58) + 'm', l: 'per session' }, [{ v: '6 wk', l: 'repeats' }, { v: '3 blocks', l: 'hyp → str → peak' }, { v: 'Ongoing', l: 'blocks you approve' }][S.kind ?? 1]],
      rev: revRows.map(r => ({ m: r[0], v: r[1], w: (r[1] / 20 * 100) + '%', c: S.mus[r[0]] === 1 ? 'var(--p)' : (S.mus[r[0]] === 2 ? '#C9A35A' : 'var(--ov)') })),
      focusCount
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
