// GENERATED demo logic from CoachTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { snoozed: false, auto: true, p: [true, true, true, true, false, false] }; }
  _rv() {
    const { auto, p } = this.state;
    const defs = [
      ['Volume', 'Add or trim sets from repeated comparable exposures'],
      ['Deload and recovery', 'Only after broad repeated hard misses'],
      ['Exercises', 'Swap lifts that stall or bother you'],
      ['Phase', 'Advance or repeat a phase from your evidence'],
      ['Split', 'Change how days are organised'],
      ['Frequency', 'Change training days per week']
    ];
    const on = (b) => b ? 'true' : 'false';
    return {
      snoozed: this.state.snoozed, laterP: this.state.snoozed ? 'true' : 'false', laterLbl: this.state.snoozed ? 'Reminded' : 'Later', later: () => this.setState({ snoozed: !this.state.snoozed }),
      gC: on(!auto), aC: on(auto),
      gBg: auto ? 'transparent' : 'var(--s)', gFg: auto ? 'var(--osv)' : 'var(--os)',
      aBg: auto ? 'var(--p)' : 'transparent', aFg: auto ? 'var(--op)' : 'var(--osv)',
      pickGuided: () => this.setState({ auto: false, p: [false, false, false, false, false, false] }),
      pickAuto: () => this.setState({ auto: true, p: [true, true, true, true, false, false] }),
      changes: [
        { k:'D', t:'Deload week 6.', d:'Sets −40%, loads held, RIR 4.' },
        { k:'P', t:'Strength phase.', d:'Squat and bench move to 3–5 top sets.' },
        { k:'V', t:'Back +2 sets.', d:'Lats under MEV 3 of 5 weeks.' },
        { k:'X', t:'Swap incline press.', d:'Stalled 3 exposures; ranked alternative.' }
      ],
      evidence: [
        { v:'94 / 96', l:'working sets done' }, { v:'+1.6', l:'avg RIR vs target, last 2 wks' },
        { v:'7', l:'independent PRs this block' }, { v:'0', l:'broad hard misses' }
      ],
      perms: defs.map((d, i) => ({
        t: d[0], d: d[1], on: on(p[i]), line: '0', rad: i === 0 ? '24px 24px 8px 8px' : (i === 5 ? '8px 8px 24px 24px' : '8px'),
        track: p[i] ? 'var(--p)' : 'var(--schh)', bord: p[i] ? 'none' : 'inset 0 0 0 2px var(--ol)',
        thumb: p[i] ? 'var(--op)' : 'var(--ol)', size: p[i] ? '24px' : '16px', x: p[i] ? '24px' : '8px',
        flip: () => { const n = p.slice(); n[i] = !n[i]; this.setState({ p: n }); }
      }))
    };
  }
  renderVals() { return { ...this._rv(), deadOn: !!(this.state && this.state.deadMsg), deadMsg: (this.state && this.state.deadMsg) || '', deadHide: () => this.setState({ deadMsg: '' }), dead0: () => this.setState({ deadMsg: 'Opens the permission editor for this scope.' }),  theme: this.props.dark ? 'dk' : 'lt' }; }
}
