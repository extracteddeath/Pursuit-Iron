// GENERATED demo logic from TrainingMaxes.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const L = (x, i) => ({ ...x, line: i ? '1px solid var(--schh)' : '0' });
    const RULES = [
      ['From one set', 'A calibration set of about 5 reps with 1–4 left gives an estimate; your max is 90% of it.'],
      ['Or from a recent set', 'Before a block starts you can use a clean logged set, or enter a weight you know.'],
      ['Waves come from your program', 'Each week\'s percentages are set by the program (5/3/1, Rippler, GZCLP…).'],
      ['Per lift and equipment', 'A barbell max doesn\'t carry to dumbbells; each keeps its own.'],
      ['New maxes are reviewed', 'At the end of a block you approve the next max. Nothing changes on its own.']];
    return {
      toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }), sub: 'Your program\'s loads are percentages of these', engOn: true,
        stales: [{ t: 'Barbell Bench Press max is from 9 weeks ago', d: 'A recent set, 115 × 5 with 2 left, gives a fresh estimate. Nothing already issued changes.', p90: () => set({ pct: 90 }), p85: () => set({ pct: 85 }), on90: (S.pct ?? 90) === 90 ? 'true' : 'false', on85: S.pct === 85 ? 'true' : 'false', bg90: (S.pct ?? 90) === 90 ? 'var(--otc)' : 'transparent', fg90: (S.pct ?? 90) === 90 ? 'var(--tc)' : 'inherit', bg85: S.pct === 85 ? 'var(--otc)' : 'transparent', fg85: S.pct === 85 ? 'var(--tc)' : 'inherit', revOn: !!S.rev, rev: 'New max ' + ((S.pct ?? 90) === 90 ? '127.6' : '120.55') + ' lb (was 250). Tap Approve to use it.', goT: S.rev ? 'Approve' : 'Review', go: () => S.rev ? set({ rev: false, toast: 'Max updated.' }) : set({ rev: true }), keepT: 'Keep 250', keep: () => set({ toast: 'Kept.' }) }], a: { b2: () => set({ toast: 'Squat TM 280 from the next wave.' }), b3: () => set({}) },
      needOn: true, needT: '1 lift needs its max',
      needs: [{ n: 'Romanian Deadlift', d: 'Squat Focus · skipped in week 1 · it\'s in today\'s workout', act: 'Set it', actOn: true, go: () => set({ toast: 'Opens today\'s workout to calibrate.' }) }],
      maxOn: true, maxT: 'Block 1 · 4 maxes',
      maxes: [['Back Squat', 'Squat Focus · approved Dec 7', '249.75'], ['Barbell Bench Press', 'Bench Focus · approved Dec 8', '205.35'], ['Conventional Deadlift', 'Deadlift Focus · approved Dec 9', '330'], ['Barbell Overhead Press', 'Bench Focus · approved Dec 9', '120']]
        .map((m, i) => L({ n: m[0], d: m[1], v: m[2], u: 'lb', go: () => set({ toast: 'Opens ' + m[0] + '.' }) }, i)),
      emptyOn: false, emptyT: '',
      rules: RULES.map((r, i) => L({ k: r[0], v: r[1] }, i))
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
