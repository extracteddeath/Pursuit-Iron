// GENERATED demo logic from ExercisesTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { f: 'All', sel: 0, q: '', tab: 0, fav: { 0: true, 3: true } }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    const sw = (on) => ({ on: on ? 'true' : 'false', track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px' });
    const seg = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chip = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const all = [
      { n:'Back Squat', m:'Quads · glutes · Barbell', g:'Legs', ab:'SQ', today:true, e1:304, plan:'2×/wk', mus:[['Quads',1],['Glutes',1],['Adductors',0],['Lower back',0]], pin:[['Rack','4'],['Safeties','9']], cues:['Brace before you unrack.','Knees track over toes; sit between the hips.','Drive the floor away; chest stays up.'] },
      { n:'Chest-Supported Row', m:'Upper back · lats · Dumbbell', g:'Back', ab:'RW', today:true, e1:124, plan:'2×/wk', mus:[['Upper back',1],['Lats',1],['Rear delts',0],['Biceps',0]], pin:[['Bench','30°'],['Chest pad','3']], cues:['Chest stays on the pad.','Lead with the elbows.','Pause at the top.'] },
      { n:'Incline DB Press', m:'Upper chest · front delts · Dumbbell', g:'Chest', ab:'IP', today:true, e1:93, plan:'2×/wk', mus:[['Chest',1],['Front delts',0],['Triceps',0]], pin:[['Bench','notch 3']], cues:['Shoulder blades set.','Elbows under the wrists.','Touch the upper chest.'] },
      { n:'Bench Press', m:'Chest · triceps · Barbell', g:'Chest', ab:'BP', today:false, e1:232, plan:'2×/wk', mus:[['Chest',1],['Triceps',0],['Front delts',0]], pin:[['Rack','J-hooks 7']], cues:['Feet planted.','Bar to the lower chest.','Press back toward the rack.'] },
      { n:'Lat Pulldown', m:'Lats · Cable · wide or close grip', g:'Back', ab:'LP', today:false, e1:188, plan:'1×/wk', mus:[['Lats',1],['Biceps',0]], pin:[['Thigh pad','4']], cues:['Lean back slightly.','Pull to the upper chest.','Control the return.'] },
      { n:'Romanian Deadlift', m:'Hamstrings · glutes · Barbell', g:'Legs', ab:'RD', today:true, e1:279, plan:'2×/wk', mus:[['Hamstrings',1],['Glutes',1],['Lower back',0]], pin:[], cues:['Soft knees.','Push the hips back.','Bar stays close.'] },
      { n:'Cable Lateral Raise', m:'Side delts · Cable', g:'Shoulders', ab:'LR', today:true, e1:31, plan:'2×/wk', mus:[['Side delts',1]], pin:[['Pulley','lowest']], cues:['Stand side-on.','Lead with the elbow.','No swing.'] },
      { n:'Reverse Wrist Curl', m:'Forearms · extension · Dumbbell', g:'Arms', ab:'WC', today:true, e1:47, plan:'1×/wk', mus:[['Forearms',1]], pin:[], cues:['Forearms on the thighs.','Full range.','Slow lowering.'] },
      { n:'Hammer Curl', m:'Brachialis · Dumbbell', g:'Arms', ab:'HC', today:false, e1:61, plan:'1×/wk', mus:[['Brachialis',1],['Biceps',0],['Forearms',0]], pin:[], cues:['Neutral grip.','Elbows still.','Squeeze at the top.'] }
    ];
    const fl = ['All', 'Today', 'Favorites', 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms'];
    const qq = S.q.trim().toLowerCase();
    const idx = all.map((x, i) => i).filter(i => { const x = all[i]; return (S.f === 'All' || (S.f === 'Today' ? x.today : S.f === 'Favorites' ? !!S.fav[i] : x.g === S.f)) && (!qq || (x.n + ' ' + x.m).toLowerCase().includes(qq)); });
    const tints = ['var(--pc)', 'var(--tc)', 'var(--sch)'];
    const d = all[S.sel];
    const ks = [.86, .87, .89, .9, .9, .93, .92, .94, .95, .97, .98, 1], v = ks.map(k => d.e1 * k), lo = d.e1 * .82, hi = d.e1 * 1.02;
    const X = i => (10 + i * 400 / (v.length - 1)).toFixed(1), Y = x => (10 + (hi - x) / (hi - lo) * 120).toFixed(1);
    const pts = v.map((x, i) => X(i) + ',' + Y(x));
    const r5 = (x) => Math.round(x / 5) * 5;
    return {
      q: S.q, setQ: (e) => set({ q: e.target.value }), none: idx.length === 0,
      fl: fl.map(t => ({ t, ...chip(S.f === t), pick: () => set({ f: t }) })),
      vis: idx.map((i, k) => ({ ...all[i], e1: all[i].e1, tint: tints[i % 3], cur: i === S.sel ? 'true' : 'false', bg: i === S.sel ? 'var(--pc)' : 'transparent', rad: i === S.sel ? '20px' : '16px', pick: () => set({ sel: i, tab: 0 }) })),
      d, favOn: S.fav[S.sel] ? 'true' : 'false', favFill: S.fav[S.sel] ? 'currentColor' : 'none', favFg: S.fav[S.sel] ? 'var(--p)' : 'var(--os)', flipFav: () => set({ fav: { ...S.fav, [S.sel]: !S.fav[S.sel] } }),
      tabs: ['Overview', 'History', 'Alternatives'].map((t, i) => ({ t, on: S.tab === i ? 'true' : 'false', fg: S.tab === i ? 'var(--p)' : 'var(--osv)', op: S.tab === i ? 1 : 0, go: () => set({ tab: i }) })),
      tOver: S.tab === 0, tHist: S.tab === 1, tAlt: S.tab === 2,
      gain: '+' + (d.e1 - Math.round(d.e1 * .86)) + ' lb since Sep', pts: pts.join(' '), area: 'M' + pts.join(' L') + ' L410,135 L10,135 Z',
      dots: v.map((x, i) => { const r = i === v.length - 1 ? 5.5 : 3; return 'M' + (X(i) - r) + ' ' + Y(x) + ' a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0 a' + r + ' ' + r + ' 0 1 0 ' + (-2 * r) + ' 0'; }).join(' '),
      recs: [{ v: r5(d.e1 * .79) + '', l: 'Heaviest' }, { v: d.e1 + '', l: 'Best e1RM' }, { v: r5(d.e1 * .79) + '×8', l: 'Best set' }],
      pinChips: d.pin.length ? d.pin.map(p => p[0] + ' ' + p[1]).join(' · ') : 'Nothing pinned yet',
      mus: d.mus.map(([t, p]) => ({ t, bg: p ? 'var(--p)' : 'transparent', fg: p ? 'var(--op)' : 'var(--os)', bd: p ? 'none' : 'inset 0 0 0 1px var(--ov)' })),
      cues: d.cues.map((t, i) => ({ n: i + 1, t })),
      hist: ['Mon Dec 7', 'Mon Nov 30', 'Thu Nov 26', 'Mon Nov 23', 'Thu Nov 19', 'Mon Nov 16'].map((dd, k) => { const w = r5(d.e1 * (.79 - k * .015)); return { d: dd, e: Math.round(d.e1 * (1 - k * .012)), s: [w + ' × 8', r5(w * .9) + ' × 8', r5(w * .9) + ' × 8'] }; }),
      alts: ({ SQ: ['Hack Squat · machine A', 'Safety-Bar Squat', 'Leg Press', 'Goblet Squat'], RW: ['Seal Row', 'Seated Cable Row', 'One-Arm DB Row', 'Machine Row'], IP: ['Incline Barbell Press', 'Low-Incline Machine Press', 'Incline Smith Press', 'Deficit Push-Up'], BP: ['DB Bench Press', 'Machine Chest Press', 'Smith Bench', 'Push-Up'], LP: ['Pull-Up', 'Single-Arm Pulldown', 'Machine Pulldown', 'Band Pulldown'], RD: ['DB Romanian Deadlift', 'Good Morning', '45° Back Extension', 'Seated Leg Curl'], LR: ['DB Lateral Raise', 'Machine Lateral Raise', 'Lean-Away DB Raise', 'Band Lateral Raise'], WC: ['Cable Reverse Curl', 'EZ-Bar Reverse Curl', 'Wrist Roller', 'Band Wrist Extension'], HC: ['Cable Rope Curl', 'Cross-Body Curl', 'Reverse Curl', 'Preacher Hammer Curl'] }[d.ab]).map((n, k) => ({ n, m: ['Closest match · same muscles and range', 'Same muscles, different equipment', 'Easier on the joints', 'When the gym is busy'][k], s: ['94%', '88%', '81%', '66%'][k] }))
    };
  }
  renderVals() { return { ...this._rv(), deadOn: !!(this.state && this.state.deadMsg), deadMsg: (this.state && this.state.deadMsg) || '', deadHide: () => this.setState({ deadMsg: '' }), dead0: () => this.setState({ deadMsg: 'Opens Custom exercise in the detail pane.' }), dead1: () => this.setState({ deadMsg: "Pick a day in your program; the change is reviewed before it's saved." }), dead2: () => this.setState({ deadMsg: 'Opens the pinned setup editor (same as in the logger).' }), dead3: () => this.setState({ deadMsg: 'Choose which gyms have this lift; swaps use it.' }), dead4: () => this.setState({ deadMsg: 'Never suggest is now on for this lift.' }),  theme: this.props.dark ? 'dk' : 'lt' }; }
}
