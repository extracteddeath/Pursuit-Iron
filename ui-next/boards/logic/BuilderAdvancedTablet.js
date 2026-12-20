// GENERATED demo logic from BuilderAdvancedTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { v: {} }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const D = [
      ['Structure', [['blk', 'Block length', '4, 6, 8 or 10 weeks, or continuous; set in Cycle', 'pick', '6 weeks', ['4 weeks', '6 weeks', '8 weeks', '10 weeks', 'Continuous']], ['dl', 'Deload', 'last week of each block', 'pick', 'Every block', ['Every block', 'Every other block', 'When needed']], ['ph', 'Phase order', 'what each block builds toward', 'pick', 'Hypertrophy → Strength', ['Hypertrophy → Strength', 'Hypertrophy only', 'Strength → Peak']], ['days', 'Training days', 'Plan reshuffles, never doubles up', 'step', 5, 2, 6, ' /wk']]],
      ['Volume', [['start', 'Starting volume', 'sets per muscle in week 1', 'pick', 'Near MEV', ['Near MEV', 'Moderate', 'Higher']], ['ramp', 'Weekly ramp', 'fixed hypertrophy programs only', 'pick', 'Adds sets week to week', ['Adds sets week to week', 'Flat · same sets every week']], ['acc', 'Sets per accessory', 'per session · fixed hypertrophy programs only', 'pick', 'Engine default', ['Engine default', 'Up to 2', 'Up to 3', 'Up to 4', 'Up to 5', 'Up to 6', 'Up to 8']], ['cap', 'Session caps', 'up to 4 muscles · most direct sets in one session (2–20)', 'pick', 'Off', ['Off', 'Chest 6', 'Chest 6 · Quads 8']]]],
      ['Exercise selection', [['bar', 'Barbell lifts per session', 'keeps sessions recoverable', 'step', 2, 0, 4, ''], ['ss', 'Superset suggestions', 'Pursuit proposes pairs; you approve', 'sw', true], ['var', 'Variety between blocks', 'how many lifts rotate', 'pick', 'Keep favourites', ['Keep favourites', 'Rotate some', 'Rotate most']], ['ban', 'Never suggest', 'Good mornings, Upright row', 'pick', '2 lifts', ['2 lifts']]]],
      ['Loading', [['rc', 'Compound rep range', 'main lifts', 'pick', '6–10', ['4–6', '6–10', '8–12']], ['ri', 'Isolation rep range', 'accessories', 'pick', '10–20', ['8–12', '10–20', '15–30']], ['rir', 'Effort across the block', 'RIR from week 1 to the last hard week', 'pick', '3 → 1', ['3 → 1', '2 → 0', '4 → 2']], ['pm', 'Default progression', 'for new lifts', 'pick', 'Auto', ['Auto', 'Double progression', 'Linear LP']], ['amp', 'Last-set amplifiers', 'myo-reps, drops and partials on eligible lifts', 'sw', true]]],
      ['Sessions', [['len', 'Session length', 'Pursuit trims sets to fit', 'pick', '60–90 min', ['Up to 20 min', '20–40 min', '40–60 min', '60–90 min', '90–120 min', 'Over 120 min']], ['wu', 'Warm-up sets', 'generated before the first working set', 'pick', 'Main lifts', ['Main lifts', 'All lifts', 'Off']], ['rest', 'Rest between sets', 'starting point; adaptive rest adjusts', 'pick', 'By lift type', ['By lift type', 'Shorter', 'Longer']], ['live', 'Live target review', 'suggests a change mid-workout when a set misses; you approve', 'sw', false], ['arv', 'Adaptive rest review', 'suggests longer or shorter rest from your sets; you approve', 'sw', false]]]
    ];
    let nMod = 0;
    return {
      secs: D.map(([t, rows]) => ({ t, rows: rows.map(r => { const [id, name, d, kind] = r; const def = kind === 'sw' ? r[4] : r[4]; const cur = S.v[id] !== undefined ? S.v[id] : def; const mod = S.v[id] !== undefined && S.v[id] !== def; if (mod) nMod++;
        const put = (x) => set({ v: { ...S.v, [id]: x } });
        return { t: name, d, mod, isStep: kind === 'step', isSw: kind === 'sw', isPick: kind === 'pick',
          val: kind === 'step' ? cur + (r[7] || '') : cur, dn: () => kind === 'step' && put(Math.max(r[5], cur - 1)), up: () => kind === 'step' && put(Math.min(r[6], cur + 1)),
          sw: sw(!!cur), swDisp: kind === 'sw' ? 'flex' : 'none', flip: () => kind === 'sw' && put(!cur), cycle: () => { if (kind !== 'pick') return; const o = r[5]; put(o[(o.indexOf(cur) + 1) % o.length]); } }; }) })),
      nMod: Object.keys(S.v).length ? '(' + Object.keys(S.v).length + ')' : '', reset: () => set({ v: {} })
    };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
