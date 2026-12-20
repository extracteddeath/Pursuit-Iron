// GENERATED demo logic from Session.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p);
    this.orig = [['Back Squat', [['240', '8', '2'], ['215', '8', '3'], ['215', '8', '2'], ['215', '7', '1']]], ['Bench Press', [['195', '5', '1'], ['185', '6', '2'], ['185', '6', '2'], ['185', '5', '1']]], ['Lat Pulldown', [['140', '10', '2'], ['140', '9', '2'], ['140', '8', '1']]], ['Seated Leg Curl', [['110', '13', '1'], ['110', '12', '1'], ['110', '11', '0']]], ['Cable Lateral Raise', [['20', '15', '1'], ['20', '14', '1'], ['20', '12', '0']]]];
    this.state = { d: JSON.parse(JSON.stringify(this.orig)), del: false }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const e1 = (w, r) => Math.round(Number(w) * (1 + Number(r) / 30));
    const best = { 'Back Squat': 298, 'Bench Press': 232, 'Lat Pulldown': 188, 'Seated Leg Curl': 160, 'Cable Lateral Raise': 31 };
    let ch = 0, vol = 0, sets = 0;
    const lifts = S.d.map(([n, rows], li) => {
      const top = Math.max(...rows.map(r => e1(r[0], r[1])));
      const am = n === 'Cable Lateral Raise' ? (S.amp || ['4', '4', '3']) : null;
      return { n, ampOn: !!am, ampT: 'After set 3 · myo-reps', ampSum: am ? 'Activation ' + rows[2][1] + ' + ' + am.join(' + ') + ' = ' + (Number(rows[2][1]) + am.reduce((a, b) => a + Number(b || 0), 0)) + ' reps' : '', ampRows: (am || []).map((r, k) => ({ n: 'Mini ' + (k + 1), w: rows[2][0] + ' lb', r, setR: (e) => { const x = am.slice(); x[k] = e.target.value.replace(/[^0-9]/g, ''); set({ amp: x }); } })), pr: top > best[n] ? 'PR · e1RM ' + top : '', sets: rows.map((r, si) => { const o = this.orig[li][1][si], c = o[0] !== r[0] || o[1] !== r[1]; if (c) ch++; vol += Number(r[0]) * Number(r[1]); sets++;
        return { k: si + 1, w: r[0], r: r[1], rir: 'RIR ' + r[2], note: c ? 'was ' + o[1] + ' × ' + o[0] : '', noteFg: 'var(--p)', bg: c ? 'var(--tc)' : 'transparent',
          setW: (e) => { const d = JSON.parse(JSON.stringify(S.d)); d[li][1][si][0] = e.target.value.replace(/[^0-9.]/g, ''); set({ d }); },
          setR: (e) => { const d = JSON.parse(JSON.stringify(S.d)); d[li][1][si][1] = e.target.value.replace(/[^0-9]/g, ''); set({ d }); } }; }) };
    });
    const prs = lifts.filter(l => l.pr).length;
    const am0 = ['4', '4', '3'], am1 = S.amp || am0, amCh = am1.some((r, k) => r !== am0[k]), sum = (x) => x.reduce((a, b) => a + Number(b || 0), 0);
    return { ampCorr: amCh, ampCorrT: 'Myo-reps on set 3: ' + (12 + sum(am0)) + ' → ' + (12 + sum(am1)) + ' reps.', ampCorrD: 'Only this amplifier\'s total changes. Working sets, records, e1RM and next loads are unaffected because stages never count toward them.', lifts, undoOn: !S.undone, undoTxt: S.undoC ? 'Puts Bench Press set 2 back to 185 × 6. Later sessions already issued stay as issued.' : 'Last correction · Bench Press set 2, Dec 12', undoLbl: S.undoC ? 'Confirm undo' : 'Undo', undo: () => S.undoC ? set({ undone: true, undoC: false }) : set({ undoC: true }), corrected: ch > 0, corrTxt: ch + (ch === 1 ? ' set corrected.' : ' sets corrected.') + ' Records, e1RM and next loads recompute from the corrected sets; the original entry is kept in the audit log.',
      stats: [{ v: String(sets), l: 'working sets' }, { v: Math.round(vol / 100) / 10 + 'k', l: 'lb moved' }, { v: String(prs), l: prs === 1 ? 'PR' : 'PRs' }],
      confirmDel: S.del, showDel: !S.del, askDel: () => set({ del: !S.del }), doDel: () => set({ del: false }), delNoteOn: false, delNote: 'Only your latest workout outside a program can be deleted for now.' };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
