// GENERATED demo logic from WorkoutTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"wide":{"editor":"boolean","default":true},"saveFail":{"editor":"boolean","default":false},"recovered":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p) {
    super(p);
    const W = (w, r, t, l) => ({ w, r, rir: '–', warm: true, done: true, t, l });
    const S = (w, r, rir, t, ts, l, ls, done, ext) => ({ w, r, rir, plan: rir, warm: false, done, t, ts, l, ls, ext });
    this.ex = [
      { id: 'sq', n: 'Back Squat', meta: 'Top set + back-off · Barbell 45 lb', bar: true, ampNo: { drop: 'Not authorized for this lift: the engine doesn’t review drop sets on barbell back squat.', partials: 'Not authorized for this lift: lengthened partials aren’t reviewed for barbell back squat.' }, step: 5, best: 304, rest: 180, prog: 'top set',
        tip: ['Top set first.', 'Aim 245 for 6–8 at 2 RIR, then back-offs at −10%.'],
        sets: [W('135', '5', '5 @ 135', '5 @ 135'), W('185', '3', '3 @ 185', '3 @ 185'),
          S('245', '7', '2', '6–8 @ 245', 'Top set · +5 lb', '8 @ 240', 'RIR 2 · Mon', true),
          S('220', '8', '3', '8 @ 220', 'Back-off −10%', '8 @ 215', 'RIR 3', false), S('220', '8', '2', '8 @ 220', 'Back-off', '8 @ 215', 'RIR 2', false),
          S('220', '8', '2', '8 @ 220', 'Back-off', '7 @ 215', 'RIR 1', false)] },
      { id: 'row', n: 'Chest-Supported Row', meta: 'Double progression · Dumbbells', db: true, step: 5, best: 124, rest: 120, prog: 'reps then load',
        tip: ['Chase reps.', 'Hit 12 on every set and the dumbbells go up 5 lb.'],
        sets: [S('90', '11', '2', '8–12 @ 90', '12s on all → 95', '11 @ 90', 'RIR 2', false), S('90', '10', '2', '8–12 @ 90', '', '10 @ 90', 'RIR 2', false), S('90', '10', '1', '8–12 @ 90', '', '9 @ 90', 'RIR 1', false)] },
      { id: 'inc', n: 'Incline DB Press', meta: 'Double progression · Dumbbells', db: true, step: 5, best: 93, rest: 120, prog: 'reps then load',
        tip: ['Stalled 3 exposures.', 'Hold 70 and add one rep anywhere; Coach will review a swap at the block end.'],
        sets: [S('70', '10', '2', '8–12 @ 70', '', '10 @ 70', 'RIR 1', false), S('70', '10', '2', '8–12 @ 70', '', '9 @ 70', 'RIR 1', false), S('70', '9', '1', '8–12 @ 70', '', '9 @ 70', 'RIR 0', false)] },
      { id: 'rdl', n: 'Romanian Deadlift', meta: 'Linear · Barbell 45 lb · pinned RIR 2', bar: true, step: 5, best: 279, rest: 150, prog: '+5 each week',
        tip: ['Linear.', '+5 lb from last week. RIR is pinned at 2 by you.'],
        sets: [S('225', '8', '2', '8 @ 225', '+5 lb', '8 @ 220', 'RIR 2', false), S('225', '8', '2', '8 @ 225', '', '8 @ 220', 'RIR 2', false), S('225', '8', '2', '8 @ 225', '', '8 @ 220', 'RIR 3', false)] },
      { id: 'lat', n: 'Cable Lateral Raise', meta: 'Double progression · Cable · myo-reps on last set', step: 2.5, best: 31, rest: 90, prog: 'reps then load',
        tip: ['Myo-reps after set 3.', 'Set 3 is the activation set; minis follow at the same load.'],
        sets: [S('20', '15', '2', '12–20 @ 20', '', '15 @ 20', 'RIR 2', false), S('20', '14', '2', '12–20 @ 20', '', '14 @ 20', 'RIR 2', false), S('20', '14', '1', '12–20 @ 20', 'Last set', '13 @ 20 + myo', 'RIR 1', false)], amp: { kind: 'myo', src: 'auto', status: 'planned' } },
      { id: 'wr', n: 'Reverse Wrist Curl', meta: 'Extension · forearm · Dumbbell', db: true, noRef: true, step: 2.5, best: 47, rest: 60, prog: 'reps then load',
        tip: ['Wrist extension.', 'Full range; pause at the top.'],
        sets: [S('30', '18', '2', '15–20 @ 30', '', '17 @ 30', 'RIR 2', false), S('30', '16', '2', '15–20 @ 30', '', '16 @ 30', 'RIR 2', false), S('30', '15', '2', '15–20 @ 30', '', '15 @ 30', 'RIR 1', false)] }
    ];

    const X = {
      sq: { mus: [['Quads', 1], ['Glutes', 1], ['Adductors', 0], ['Lower back', 0]], cues: ['Brace before you unrack.', 'Knees track over toes; sit between the hips.', 'Drive the floor away; chest stays up.'], note: 'Belt from the top set.', setup: [['Rack', '4'], ['Safeties', '9']],
        alts: [['Hack Squat', 'Same quad dose, less back. Machine free at Home gym.', 'est. 270 lb', 270], ['Safety Bar Squat', 'Easier on shoulders and elbows.', 'est. 225 lb', 225], ['Leg Press', 'Quads with no spinal load.', 'est. 450 lb', 450]] },
      row: { mus: [['Upper back', 1], ['Lats', 1], ['Rear delts', 0], ['Biceps', 0]], cues: ['Chest stays on the pad.', 'Pull elbows toward the hips.', 'Pause one count at the top.'], note: 'Feet on the cross-bar.', setup: [['Bench', '30°'], ['Chest pad', '3']],
        alts: [['Seated Cable Row', 'Same back dose; constant tension.', 'est. 140 lb', 140], ['One-Arm DB Row', 'Free bench needed; more lat.', 'est. 95 lb', 95], ['Machine Row', 'Not at Home gym.', 'unavailable', 0]] },
      inc: { mus: [['Upper chest', 1], ['Front delts', 0], ['Triceps', 0]], cues: ['Shoulder blades pinned back.', 'Lower to the upper chest, elbows ~45°.', 'Press up and slightly back.'], note: '', setup: [['Bench', 'notch 3']],
        alts: [['Low-Incline Smith Press', 'Stalled lift; same chest dose, easier to load in small jumps.', 'est. 135 lb', 135], ['Incline Barbell Press', 'Same pattern; heavier loading.', 'est. 155 lb', 155], ['Incline Machine Press', 'Not at Home gym.', 'unavailable', 0]] },
      rdl: { mus: [['Hamstrings', 1], ['Glutes', 1], ['Lower back', 0]], cues: ['Soft knees, push hips back.', 'Bar stays against the legs.', 'Stop when the hips stop.'], note: 'Straps from set 2.', setup: [],
        alts: [['Seated Leg Curl', 'Hamstrings with no back load.', 'est. 110 lb', 110], ['DB Romanian Deadlift', 'Same pattern, lighter loading.', 'est. 80 lb', 80], ['Good Morning', 'More lower back.', 'est. 135 lb', 135]] },
      lat: { mus: [['Side delts', 1]], cues: ['Lead with the elbow.', 'Stop at shoulder height.', 'Control the way down.'], note: 'Stand side-on; cable runs behind the back.', setup: [['Pulley', 'lowest']],
        alts: [['DB Lateral Raise', 'Same side-delt dose.', 'est. 25 lb', 25], ['Machine Lateral Raise', 'Not at Home gym.', 'unavailable', 0], ['Lean-Away DB Raise', 'Longer range at the bottom.', 'est. 20 lb', 20]] },
      wr: { mus: [['Forearm extensors', 1]], cues: ['Forearms on the bench, wrists off the edge.', 'Lift the knuckles, pause at the top.', 'Full stretch at the bottom.'], note: '', setup: [],
        alts: [['EZ Reverse Curl', 'Extensors plus brachioradialis.', 'est. 50 lb', 50], ['Cable Wrist Extension', 'Constant tension.', 'est. 20 lb', 20], ['Band Wrist Extension', 'Light, travel-friendly.', 'band', 0]] }
    };
    this.ex.forEach(e => Object.assign(e, X[e.id]));
    this.X0 = {}; this.ex.forEach(e => { this.X0[e.id] = e.n; });
    this.ex[4].sets[2].minis = [];
    const styles = ['auto', 'double', 'double', 'linear', 'double', 'double'], autoNames = ['Top set + back-off', 'Double progression', 'Double progression', 'Linear', 'Double progression', 'Double progression'];
    this.ex.forEach((e, i) => { e.style = styles[i]; e.autoName = autoNames[i]; });
    this.ex.forEach(e => e.sets.forEach(x => { if (!x.done && !x.warm) x.rir = ''; }));
    this.ex[4].ss = 'A1'; this.ex[5].ss = 'A2'; this.ex[4].rest = 75; this.ex[5].rest = 75;
    this.state = { paused: null, scale: 'rir', routine: false, repeat: 0, goal: {}, skipConfirm: false, ssApplied: false, focus: false, saved: false, dark: !!p.dark, gripOn: false, restMin: false, snack: null, sheet: null, hurt: { area: 'Knee', sev: 0, act: 0 }, scope: 0, inj: {}, feel: {}, order: [0, 1, 2, 3, 4, 5], pos: 0, sel: null, rateFor: null, rest: { at: Date.now() - 13000, dur: 180, label: 'next · 8 @ 220' },
      last: false, lineup: false, warmOpen: false, t0: Date.now() - (32 * 60 + 14) * 1000, rev: 0 };
  }
  componentDidMount() { this.tick = setInterval(() => this.forceUpdate(), 1000); }
  componentWillUnmount() { clearInterval(this.tick); }
  mut(fn) { fn(this.ex); this.setState({ rev: this.state.rev + 1 }); }
  renderVals() {
    const st = this.state, now = Date.now();
    const exIdx = st.order[st.pos], ex = this.ex[exIdx], X0 = this.X0;
    const unit = 'lb';
    const fmt = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    const plates = (w) => { let r = (Number(w) - 45) / 2; const out = []; if (!(r > 0)) return out; [45, 35, 25, 10, 5, 2.5].forEach(p => { while (r >= p - 1e-9) { out.push(p); r -= p; } }); return out; };
    const e1 = (w, r) => Math.round(Number(w) * (1 + Number(r) / 30));
    const firstOpen = ex.sets.findIndex(s => !s.done);
    const selIdx = st.sel && st.sel.ex === exIdx ? st.sel.i : firstOpen;
    const warmDone = ex.sets.filter(s => s.warm).every(s => s.done);
    const warmN = ex.sets.filter(s => s.warm).length;
    const hideWarm = warmN > 0 && warmDone && !st.warmOpen && !(selIdx >= 0 && ex.sets[selIdx] && ex.sets[selIdx].warm);
    let workNo = 0;
    const rows = ex.sets.map((s, i) => ({ s, i, label: s.warm ? 'W' : (s.drop ? 'D' : String(++workNo)) }));
    const logSet = (i) => {
      const s = ex.sets[i], willDo = !s.done;
      this.mut(() => { s.done = willDo; });
      if (willDo) {
        const nextOpen = ex.sets.findIndex((x, j) => j > i && !x.done);
        let snackMsg = (s.warm ? 'Warm-up' : 'Set') + ' logged';
        const nxSnap = nextOpen >= 0 ? { ...ex.sets[nextOpen] } : null, nxRef = nextOpen >= 0 ? ex.sets[nextOpen] : null;
        if (!s.warm && !s.ext && nextOpen >= 0 && !ex.sets[nextOpen].warm) {
          const m = (s.t || '').match(/^(\d+)(?:–(\d+))?/), lo = m ? Number(m[1]) : 0, hi = m ? Number(m[2] || m[1]) : 0, r = Number(s.r), nx = ex.sets[nextOpen];
          if (hi && r >= hi + 2) { this.mut(() => { nx.sug = { d: ex.step, why: r + ' reps is ' + (r - hi) + ' past the top of ' + (s.t || '').split(' @')[0] }; }); snackMsg = 'Set logged · a change is suggested for the next set'; }
          else if (lo && r <= lo - 2) { this.mut(() => { nx.sug = { d: -ex.step, why: r + ' reps is ' + (lo - r) + ' short of ' + (s.t || '').split(' @')[0] }; }); snackMsg = 'Set logged · a change is suggested for the next set'; }
        }
        this.state.snack = { at: Date.now(), msg: snackMsg, fn: () => this.mut(() => { s.done = false; if (nxRef && nxSnap) { nxRef.w = nxSnap.w; nxRef.ts = nxSnap.ts; nxRef.tuned = nxSnap.tuned; nxRef.sug = nxSnap.sug; } }) };
        const pIdx = ex.ss ? this.ex.findIndex(e => e !== ex && e.ss && e.ss[0] === ex.ss[0]) : -1;
        const partner = pIdx >= 0 ? this.ex[pIdx] : null;
        const pOpen = partner ? partner.sets.findIndex(x => !x.warm && !x.done) : -1;
        const seqPair = !!(partner && (ex.ssMode === 'seq'));
        if (i === lastWorkIdx && ex.amp && ex.amp.status === 'planned') { this.setState({ sel: null, rateFor: null, rest: null, restMin: false }); return; }
        if (partner && pOpen >= 0 && !s.warm && !s.ext && !seqPair) {
          this.setState({ pos: st.order.indexOf(pIdx), sel: null, rateFor: null, warmOpen: false, restMin: false,
            rest: { at: Date.now(), dur: ex.ss[1] === '2' ? ex.rest : 20, label: (ex.ss[1] === '2' ? 'pair done · ' : 'superset · ') + partner.n + ' · ' + partner.sets[pOpen].t } });
          return;
        }
        const ownNext = nextOpen >= 0 ? ex.sets[nextOpen] : null;
        this.setState({ sel: null, rateFor: null, restMin: false,
          rest: { at: Date.now(), dur: s.warm ? 60 : ex.rest, label: ownNext ? ('next · ' + ownNext.t) : (partner && pOpen < 0 ? 'superset done' : 'lift done') + (st.pos < st.order.length - 1 ? ' · ' + this.ex[st.order[st.pos + 1]].n + ' next' : ' · finish when ready') } });
      } else this.setState({ rateFor: null });
    };
    const bump = (i, k, d) => this.mut(() => { const s = ex.sets[i]; const v = Math.max(0, Number(s[k]) + d); s[k] = String(Math.round(v * 10) / 10); });
    const loadable = (w) => { const n = Number(w); if (!(n > 0)) return false; if (ex.bar) return n >= 45 && Math.abs(((n - 45) / 5) - Math.round((n - 45) / 5)) < 1e-9; return Math.abs(n / ex.step - Math.round(n / ex.step)) < 1e-9; };
    const snap = (w, dir) => { const n = Number(w) || 0; const base = ex.bar ? 45 : 0, st5 = ex.bar ? 5 : ex.step; let k = (n - base) / st5; k = dir < 0 ? Math.floor(k + 1e-9) : Math.ceil(k - 1e-9); if (dir < 0 && Math.abs(k * st5 + base - n) < 1e-9 && false) k--; return String(Math.max(base, Math.round((k * st5 + base) * 10) / 10)); };
    const effortOf = (s) => {
      if (s.warm) return { hint: 'Warm-up · no estimate', hintFg: 'var(--osv)', hintW: 500 };
      const plan = Number(s.plan), planTxt = isNaN(plan) ? '' : ' · plan ' + plan;
      const w = Number(s.w), r = Number(s.r); if (!(w > 0) || !(r > 0)) return { hint: 'No estimate · enter load and reps' + planTxt, hintFg: 'var(--osv)', hintW: 500 };
      if (!loadable(s.w)) return { hint: 'No estimate · this load can’t be made' + planTxt, hintFg: 'var(--osv)', hintW: 500 };
      if (ex.bw) return { hint: 'No estimate · bodyweight and assisted lifts aren’t estimated yet' + planTxt, hintFg: 'var(--osv)', hintW: 500 };
      if (ex.noRef) return { hint: 'No estimate yet · not enough comparable history' + planTxt, hintFg: 'var(--osv)', hintW: 500 };
      const x = Math.round(30 * (ex.best / w - 1) - r);
      if (x < 0) return { hint: '★ Possible PR attempt · estimate above your best e1RM' + planTxt, hintFg: 'var(--p)', hintW: 700 };
      const off = !isNaN(plan) && Math.abs(x - plan) >= 2;
      return { hint: 'Estimated ~' + x + ' RIR' + planTxt + (off ? (x > plan ? ' · lighter than planned' : ' · harder than planned') : ''), hintFg: off ? 'var(--p)' : 'var(--osv)', hintW: off ? 700 : 500 };
    };
    const rest0 = st.rest, restOver = !!(rest0 && rest0.dur - (now - rest0.at) / 1000 <= 0);
    const nextAfter = ex.sets.findIndex((x, j) => j > selIdx && !x.done);
    const bestIdx = (() => { let bi = -1, bv = 0; ex.sets.forEach((x, j) => { if (x.done && !x.warm && !x.drop && !x.ext) { const v = e1(x.w, x.r); if (v > bv) { bv = v; bi = j; } } }); return bi; })();
    const sets = rows.filter(x => !st.focus || x.i === selIdx || x.i === nextAfter || (st.rateFor && st.rateFor.ex === exIdx && st.rateFor.i === x.i)).filter(x => !(hideWarm && x.s.warm)).map(({ s, i, label }) => {
      const d = s.done, active = i === selIdx, rating = active && !d && !s.warm && !s.ext;
      const pl = plates(s.w);
      const beat = !s.warm && !ex.noRef && !ex.bw && e1(s.w, s.r) > ex.best;
      return {
        sugOn: !!s.sug && !d, sugTxt: s.sug ? (s.sug.d > 0 ? '↑ Suggested +' : '↓ Suggested −') + Math.abs(s.sug.d) + ' ' + unit + ' → ' + (Number(s.w) + s.sug.d) : '', sugWhy: s.sug ? s.sug.why + '. Weekly progression is unchanged.' : '',
        sugApply: () => { if (!s.sug) return; const old = { w: s.w, ts: s.ts, sug: s.sug }; this.mut(() => { s.w = String(Number(s.w) + s.sug.d); s.tuned = s.sug.d > 0 ? 'up' : 'down'; s.ts = (s.sug.d > 0 ? '↑ +' : '↓ −') + Math.abs(s.sug.d) + ' applied from your last set'; delete s.sug; }); this.setState({ snack: { at: Date.now(), msg: 'Change applied to set ' + label, fn: () => this.mut(() => { s.w = old.w; s.ts = old.ts; s.sug = old.sug; delete s.tuned; }) } }); },
        sugKeep: () => { const old = s.sug; this.mut(() => { delete s.sug; }); this.setState({ snack: { at: Date.now(), msg: 'Kept the planned load', fn: () => this.mut(() => { s.sug = old; }) } }); },
        failed: !!(this.props.saveFail && !st.retried && exIdx === 0 && i === 2 && d),
        label, w: s.w, r: s.r, rir: s.warm ? '–' : (s.rir === '' ? (d ? '–' : (s.plan || '–')) : (st.scale === 'rpe' && s.rir !== '–' && s.rir !== '?' ? String(10 - Number(s.rir)) : s.rir)), rirFg: s.warm ? 'var(--os)' : d ? 'var(--opc)' : (s.rir === '' ? 'var(--osv)' : (s.rir !== s.plan ? 'var(--p)' : 'var(--os)')),
        ref: st.last ? s.l : s.t, sub: s.warm ? 'Warm-up' : (this.props.saveFail && !st.retried && exIdx === 0 && i === 2 && d) ? '! Not saved · kept on this device' : (s.sug && !d) ? (s.sug.d > 0 ? '↑ Suggested +' : '↓ Suggested −') + Math.abs(s.sug.d) + ' · review' : (st.last ? s.ls : (i === bestIdx ? (beat ? '★ PR · e1RM ' + e1(s.w, s.r) : '★ Best today · e1RM ' + e1(s.w, s.r)) : (beat && !d ? 'PR pace · e1RM ' + e1(s.w, s.r) + ' if logged' : (s.ts || 'RIR ' + s.plan)))),
        subFg: (this.props.saveFail && !st.retried && exIdx === 0 && i === 2 && d) ? 'var(--err)' : (d && !s.warm ? 'var(--opc)' : ((i === bestIdx || (beat && !d) || (s.sug && !d)) && !st.last ? 'var(--p)' : 'var(--osv)')),
        bg: (this.props.saveFail && !st.retried && exIdx === 0 && i === 2 && d) ? 'var(--ec)' : d ? (s.warm ? 'var(--sch)' : 'var(--pc)') : (active ? 'var(--sc)' : 'var(--scl)'),
        selRing: active && d ? 'inset 0 0 0 2px var(--p)' : 'none', mar: active ? '6px 0' : '0',
        logLbl: d ? 'Logged' : 'Log', logBg: d ? 'var(--pc)' : 'var(--p)', logFg: d ? 'var(--opc)' : 'var(--op)',
        nfg: s.warm ? 'var(--osv)' : (d ? 'var(--opc)' : 'var(--os)'), cell: d ? 'var(--veil)' : 'var(--sch)', cfg2: d ? 'var(--opc)' : 'var(--os)', active, rating,
        pressed: d ? 'true' : 'false', cr: d ? '16px' : '999px', cbg: d ? 'var(--p)' : 'transparent', cfg: d ? 'var(--op)' : 'var(--osv)',
        ring: d ? 'none' : 'inset 0 0 0 1.5px var(--ov)',
        myo: !!(s.ext && s.done), minis: (s.minis || []).map((r, k) => ({ n: k + 1, r, tap: () => { this.mut(() => { const v = Number(s.minis[k]) - 1; if (v <= 0) s.minis.splice(k, 1); else s.minis[k] = String(v); }); } })),
        canMini: (s.minis || []).length < 5 && !(s.minis || []).some(m => Number(m) < 4),
        addMini: () => { this.mut(() => { s.minis = (s.minis || []).concat(['4']); }); this.setState({ rest: { at: Date.now(), dur: 15, label: '5 deep breaths · next mini' } }); },
        myoTxt: s.ext ? ('Activation ' + s.r + ((s.minis || []).length ? ' + minis ' + s.minis.join(', ') + ' = ' + ((s.minis || []).reduce((a, b) => a + Number(b), Number(s.r))) + ' reps' : ' · add minis until one falls short of 4')) : '',
        tap: () => logSet(i), pick: () => this.setState({ sel: { ex: exIdx, i } }),
        setW: (e) => { const v = e.target.value.replace(/[^0-9.]/g, ''); this.mut(() => { ex.sets[i].w = v; }); },
        setR: (e) => { const v = e.target.value.replace(/[^0-9]/g, ''); this.mut(() => { ex.sets[i].r = v; }); },
        wUp: () => bump(i, 'w', ex.step), wDown: () => bump(i, 'w', -ex.step), rUp: () => bump(i, 'r', 1), rDown: () => bump(i, 'r', -1),
        remove: () => { const gone = ex.sets[i]; this.mut(() => { ex.sets.splice(i, 1); });
          this.setState({ sel: null, rateFor: null, snack: { at: Date.now(), msg: 'Set ' + label + ' removed', fn: () => this.mut(() => { ex.sets.splice(i, 0, gone); }) } }); },
        delay: (rows.findIndex(x => x.i === i) * 40) + 'ms',
        plates: pl.map(v => ({ w: v >= 25 ? '12px' : (v >= 10 ? '9px' : '6px'), h: v >= 35 ? '36px' : (v >= 25 ? '30px' : (v >= 10 ? '24px' : '16px')), c: v >= 25 ? 'var(--p)' : (v >= 10 ? '#C9A35A' : 'var(--osv)') })),
        plateTxt: pl.length ? pl.join(' · ') : 'empty bar',
        ...effortOf(s),
        unload: !loadable(s.w), lo: snap(s.w, -1), hi: snap(s.w, 1),
        snapLo: () => this.mut(() => { s.w = snap(s.w, -1); }), snapHi: () => this.mut(() => { s.w = snap(s.w, 1); }),
        quick: s.warm || s.ext ? [] : [['Target', s.t], ['Last', s.l]].map(q => { const m = (q[1] || '').match(/^(\d+)(?:–(\d+))?\s*@\s*(\d+(?:\.\d+)?)/); return m ? { t: q[0] + ' ' + (m[2] ? m[1] + '–' + m[2] : m[1]) + ' × ' + m[3], go: () => this.mut(() => { s.w = m[3]; s.r = m[2] && q[0] === 'Target' ? s.r : m[1]; }) } : null; }).filter(Boolean)
          .concat([{ t: '−10% · ' + snap(Number(s.w) * 0.9, -1), go: () => this.mut(() => { s.w = snap(Number(s.w) * 0.9, -1); }) }]),
        openType: () => this.setState({ sheet: 'type', typeFor: { ex: exIdx, i } }), remLbl: s.added ? ' or remove' : '',
        pcls: restOver && i === selIdx && !d ? 'pulse' : '', compact: !active,
        rad: active ? '24px' : '18px', pad: active ? '14px 14px 16px' : '6px',
        rate: ['0', '1', '2', '3', '4+', '?'].map(v => { const on = v === s.rir || (v === '4+' && Number(s.rir) >= 4);
          return { t: st.scale === 'rpe' ? ({ '0': '10', '1': '9', '2': '8', '3': '7', '4+': '≤6', '?': '?' })[v] : v, on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)',
            pick: () => { this.mut(() => { s.rir = on ? '' : (v === '4+' ? '4' : v); }); } }; })
      };
    });
    // coach row: PR in reach beats the static tip
    const cand = ex.sets.map((s, i) => ({ s, i })).filter(x => !x.s.warm && !x.s.done && x.i === selIdx)[0];
    const pr = cand && !ex.noRef && !ex.bw && e1(cand.s.w, cand.s.r) > ex.best;
    const coach = pr ? { t: 'PR in reach.', d: cand.s.r + ' × ' + cand.s.w + ' is an e1RM of ' + e1(cand.s.w, cand.s.r) + ' (best ' + ex.best + ').', bg: 'var(--tc)', fg: 'var(--os)', icon: 'M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6L12 16.3 6.6 19.3l1.3-6L3.3 9.2l6.1-.6z' }
      : { t: ex.tip[0], d: ex.tip[1], bg: 'var(--sch)', fg: 'var(--os)', icon: 'M4 17l6-6 4 4 6-8' };
    // rest
    const snackOn = !!(st.snack && now - st.snack.at < 6000);
    const wv = (W, p, A = 3, L = 22) => { const x1 = Math.max(0, Math.min(1, p)) * W, y = 6; let d = 'M0,' + y; for (let x = 2; x <= x1; x += 2) d += ' L' + x + ',' + (y + A * Math.sin(x / L * 2 * Math.PI)).toFixed(2); return { on: d, off: x1 + 8 < W ? 'M' + (x1 + (p > 0 ? 8 : 0)) + ',' + y + ' L' + W + ',' + y : 'M0,0' }; };
    const rest = st.rest, left = rest ? rest.dur - (now - rest.at) / 1000 : 0;
    const over = rest && left <= 0;
    // session totals
    let doneAll = 0, workAll = 0;
    this.ex.forEach(e => { if (e.skipped) return; e.sets.forEach(s => { if (!s.warm) { workAll++; if (s.done) doneAll++; } }); });
    const exDone = (e) => e.sets.filter(s => !s.warm && s.done).length, exWork = (e) => e.sets.filter(s => !s.warm).length;
    const go = (p) => this.setState({ pos: p, sel: null, rateFor: null, warmOpen: false });
    const move = (p, d) => { const o = st.order.slice(), q = p + d; if (q < 0 || q >= o.length) return; [o[p], o[q]] = [o[q], o[p]];
      this.setState({ order: o, pos: st.pos === p ? q : (st.pos === q ? p : st.pos) }); };
    const allDone = doneAll === workAll;

    const sh = st.sheet, oS = (k) => () => this.setState({ sheet: k });
    const segOn = (on) => ({ on: on ? 'true' : 'false', bg: on ? 'var(--s)' : 'transparent' });
    const chipOn = (on) => ({ on: on ? 'true' : 'false', r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)' });
    const inj = st.inj[exIdx];
    const round = (v) => String(Math.max(0, Math.round(v / ex.step) * ex.step));
    let vol = 0, prs = 0;
    this.ex.forEach(e => e.sets.forEach(x => { if (!x.warm && x.done) { vol += Number(x.w) * Number(x.r); if (e1(x.w, x.r) > e.best) prs++; } }));
    const titles = { hurt: ['Something hurt?', ex.n], swap: ['Swap ' + ex.n, 'Ranked alternatives'], info: [ex.n, ex.meta], hist: ['History', ex.n + ' · last 4 sessions'], add: ['Add a set', ex.n], ex: [ex.n, ex.meta.split(' · ').slice(1).join(' · ') || ex.meta], level: ['Level remaining sets', ex.n], pin: ['Pinned for ' + ex.n, 'Setup and a note'], prog: ['Exercise progression', ex.n], why: ['Why this prescription', ex.n], exmenu: [ex.n, 'Exercise options for today'], plat: ['Plateau options', ex.n], notes: ['Session notes', 'Saved with this workout'], leave: ['Leave this workout?', doneAll + ' sets logged so far'], type: [(() => { const tf = st.typeFor; const r = tf && rows.find(x => x.i === tf.i); return r ? (r.s.warm ? 'Warm-up set' : r.s.drop ? 'Drop set' : 'Set ' + r.label) : 'Set'; })(), ex.n + ' · change type'], opts: ['Workout options', 'Applies to this device'], fin: [st.saved ? 'Workout saved' : (allDone ? 'Finish workout' : 'Finish early?'), 'Full Body B · ' + fmt((now - st.t0) / 1000)] };
    const radOf = (i, n) => n === 1 ? '24px' : i === 0 ? '24px 24px 8px 8px' : (i === n - 1 ? '8px 8px 24px 24px' : '8px');
    const histDates = ['Mon Dec 7', 'Mon Nov 30', 'Mon Nov 23', 'Mon Nov 16'];
    const work = ex.sets.filter(x => !x.warm);
    const extra = {
      sheetOpen: !!sh, sheetTitle: sh ? titles[sh][0] : '', sheetSub: sh ? titles[sh][1] : '', closeSheet: () => this.setState({ sheet: st.ret || null, ret: null, skipConfirm: false }),
      shHurt: sh === 'hurt', shSwap: sh === 'swap', shInfo: sh === 'info', shHist: sh === 'hist', shFin: sh === 'fin',
      openHurt: () => this.setState({ sheet: 'hurt', ret: null }), openSwap: () => this.setState({ sheet: 'swap', ret: null }), openInfo: oS('info'), openHist: oS('hist'), openFinish: oS('fin'),
      areas: ['Shoulder', 'Elbow', 'Wrist', 'Low back', 'Hip', 'Knee'].map(t => ({ t, ...chipOn(st.hurt.area === t), pick: () => this.setState({ hurt: { ...st.hurt, area: t } }) })),
      sevs: ['Mild', 'Moderate', 'Sharp'].map((t, k) => ({ t, ...segOn(st.hurt.sev === k), pick: () => this.setState({ hurt: { ...st.hurt, sev: k } }) })),
      acts: [['Keep going', 'Logged only. This lift stays as planned.'], ['Fewer sets', 'Keeps about half of what’s left; the rest are skipped, not failed.'], ['Swap for today', 'Logged, then pick a ranked alternative.'], ['Stop this lift', 'The remaining sets are skipped, not failed.'], ['Lighter today · proposed', 'Waiting on engine support: start the remaining sets lighter; progression ignores this session.']]
        .map((a, k) => { const on = st.hurt.act === k; return { t: a[0], d: a[1], on: on ? 'true' : 'false', r: on ? '16px' : '20px', bg: on ? 'var(--p)' : 'var(--s)', fg: on ? 'var(--op)' : 'var(--os)', pick: () => this.setState({ hurt: { ...st.hurt, act: k } }) }; }),
      saveHurt: () => {
        const h = st.hurt, sev = ['mild', 'moderate', 'sharp'][h.sev];
        let text = '';
        if (h.act === 0) { this.mut(() => ex.sets.forEach(x => { if (!x.warm && !x.done) { x.w = round(Number(x.w) * 0.8); x.ts = 'Lighter · ' + h.area.toLowerCase(); } })); text = 'Remaining sets start lighter today. Adjust any of them.'; }
        if (h.act === 2) { const n = ex.sets.filter(x => !x.warm && !x.done).length; this.mut(() => { ex.sets = ex.sets.filter(x => x.warm || x.done); }); text = n + ' sets skipped, not failed.'; }
        this.setState({ inj: { ...st.inj, [exIdx]: { t: h.area + ' · ' + sev + '.', d: text || 'Choose a swap below.' } }, sheet: h.act === 1 ? 'swap' : null, sel: null });
      },
      inj: !!inj, injTitle: inj ? inj.t : '', injText: inj ? inj.d : '', clearInj: () => { const n = { ...st.inj }; delete n[exIdx]; this.setState({ inj: n }); },
      scopes: ['This workout', 'Rest of block'].map((t, k) => ({ t, ...segOn(st.scope === k), pick: () => this.setState({ scope: k }) })),
      alts: (ex.alts || []).map((a, k) => ({ rank: k + 1, n: a[0], why: a[1], start: a[2], tint: a[3] ? 'var(--pc)' : 'var(--schh)',
        pick: () => { if (!a[3]) return; this.mut(() => { ex.n = a[0]; ex.meta = (st.scope ? 'Swapped for the block' : 'Swapped for today') + ' · was ' + X0[ex.id];
          ex.best = Math.round(a[3] * 1.3); ex.bar = /Barbell|Squat|Good|Smith/.test(a[0]) && !/Hack|Safety/.test(a[0]); ex.db = /DB/.test(a[0]); ex.hist = [];
          ex.sets.forEach(x => { if (!x.done) { x.w = String(x.warm ? Math.round(a[3] * 0.5 / ex.step) * ex.step : a[3]); x.l = '—'; x.ls = 'new lift'; x.t = x.t.split('@')[0] + '@ ' + x.w; } }); });
          this.setState({ sheet: null, sel: null }); } })),
      infoMus: (ex.mus || []).map(m => ({ t: m[0], bg: m[1] ? 'var(--p)' : 'transparent', fg: m[1] ? 'var(--op)' : 'var(--os)' })).map((m, k) => ({ ...m, bg: (ex.mus[k][1] ? 'var(--p)' : 'transparent') + (ex.mus[k][1] ? '' : ';box-shadow:inset 0 0 0 1px var(--ov)') })),
      infoCues: (ex.cues || []).map((t, k) => ({ n: k + 1, t })), 
      hist: ex.hist && !ex.hist.length ? [] : histDates.map((d, k, all) => { const sets = work.map(x => (x.l && x.l !== '—' ? x.l : x.t).replace(/@ (\d+(\.\d+)?)/, (m0, w) => '@ ' + (Number(w) - k * ex.step))).filter(Boolean);
        const e = Math.max(...sets.map(t => { const m = t.match(/^(\d+)[^@]*@ (\d+(\.\d+)?)/); return m ? e1(m[2], m[1]) : 0; })); const ampH = ex.id === 'lat' ? ['Set 3 + myo-reps · 13 + 4 + 4 + 3 = 24 reps at 20', 'Set 3 + myo-reps · 13 + 4 + 3 = 20 reps at 20 · ended: mini 3 fell short', 'Set 3 + myo-reps · skipped', 'Set 3 + myo-reps · 12 + 4 + 4 = 20 reps at 17.5'][k] : ex.id === 'wr' && k === 1 ? 'Set 3 + lengthened partials · +5 at 30' : ''; return { d, sets, e: e || '—', rad: radOf(k, all.length), ampOn: !!ampH, amp: ampH }; }),
      histEmpty: !!(ex.hist && !ex.hist.length),
      finStats: [{ v: doneAll + '/' + workAll, l: 'working sets' }, { v: Math.round(vol / 100) / 10 + 'k', l: 'lb moved' }, { v: String(prs), l: prs === 1 ? 'PR' : 'PRs' }],
      finEarly: !allDone, finEarlyTxt: (workAll - doneAll) + ' sets not logged will be saved as omitted, not failed. Progression, volume and streaks ignore them.',
      feel: ['Quads', 'Upper back', 'Chest', 'Side delts'].map(m => ({ m, opts: ['Barely', 'Good', 'Too much'].map((t, k) => { const on = st.feel[m] === k;
        return { t, on: on ? 'true' : 'false', bg: on ? 'var(--p)' : 'transparent', fg: on ? 'var(--op)' : 'var(--os)', pick: () => this.setState({ feel: { ...st.feel, [m]: k } }) }; }) }))
    };
    const wide = !!(this.props.wide ?? true);
    const addAt = (pos, obj) => { obj.added = true; this.mut(() => { ex.sets.splice(pos, 0, obj); }); this.setState({ sheet: null, sel: { ex: exIdx, i: pos } }); };
    const lastWork = work[work.length - 1] || ex.sets[ex.sets.length - 1];
    const firstWorkIdx = ex.sets.findIndex(x => !x.warm);
    const lastWorkIdx = ex.sets.length - 1 - ex.sets.slice().reverse().findIndex(x => !x.warm);
    const prMap = {}; this.ex.forEach(e => e.sets.forEach(x => { if (!x.warm && x.done && e1(x.w, x.r) > e.best) prMap[e.n] = Math.max(prMap[e.n] || 0, e1(x.w, x.r)); }));
    const ramp = (() => { const f = ex.sets.find(x => !x.warm); if (!f) return []; const w0 = Number(f.w); const out = []; [[0.4, 5], [0.6, 3], [0.8, 1]].forEach(([k, r]) => { const w = Math.max(45, Math.round(w0 * k / 5) * 5); if (!out.length || w > Number(out[out.length - 1].w)) out.push({ w: String(w), r: String(r) }); }); return out; })();
    const tf = st.typeFor && st.typeFor.ex === exIdx ? ex.sets[st.typeFor.i] : null;
    const curType = tf ? (tf.warm ? 'warm' : tf.drop ? 'drop' : tf.ext ? 'myo' : tf.fail ? 'fail' : 'work') : '';
    const setType = (k) => { if (!tf) return; this.mut(() => { tf.warm = k === 'warm'; tf.drop = k === 'drop'; tf.ext = k === 'myo'; if (k === 'fail') { tf.fail = true; tf.plan = '0'; if (tf.done) tf.rir = '0'; tf.ts = 'To failure · 0 RIR'; } else if (tf.fail) { tf.fail = false; tf.plan = '2'; if (tf.done) tf.rir = '2'; tf.ts = ''; } if (k === 'myo' && !tf.minis) tf.minis = [];
      if (k === 'warm') tf.rir = '–'; else if (tf.rir === '–') tf.rir = tf.done ? (tf.plan || '2') : '';
      if (k === 'drop') tf.ts = 'Drop · no rest before'; if (k === 'myo') tf.ts = 'Then minis of 4'; if (k === 'work' && /Drop|minis/.test(tf.ts || '')) tf.ts = ''; });
      this.setState({ sheet: null }); };
    const PROG = { auto: 'Auto', double: 'Double progression', dynamic: 'Dynamic double', ladder: 'Rep ladder', linear: 'Linear LP', wave: 'Wave loading', e1rm: 'e1RM autoregulation' };
    const PROGD = { auto: 'Let Pursuit choose for this exercise', double: 'Build reps, then raise the load', dynamic: 'Progress each set from its previous result', ladder: 'Build reps in steps before adding load', linear: 'Add load as successful sessions accumulate', wave: 'Vary load and reps across the block', e1rm: 'Set loads from estimated strength' };
    const progLbl = ex.style === 'auto' ? 'Auto · ' + ex.autoName : PROG[ex.style];
    const goalV = st.goal[exIdx] ?? Math.ceil(ex.best * 1.05 / 5) * 5;
    const sparkVals = [ex.best * .95, ex.best * .96, ex.best * .975, ex.best * .97, ex.best * .99, ex.best];
    const sk = (k, o) => this.setState({ sheet: k, ...(o || {}) });
    const workIdx = ex.sets.map((x, i) => i).filter(i => !ex.sets[i].warm);
    const nextWork = ex.sets.findIndex(x => !x.warm && !x.done);

    const AMP = {
      myo: { t: 'Myo-reps', k: 'M', rest: 20, desc: 'Minis at the same load, short rests, until one falls short', mk: (b) => [0, 1, 2].map(j => ({ n: 'Mini ' + (j + 1), w: b.w, target: '3–5', lo: 3, r: '4' })) },
      drop: { t: 'Drop sets', k: 'D', rest: 10, desc: 'Lighter stages straight after, with a short strip', mk: (b) => [0.8, 0.6].map((f, j) => ({ n: 'Drop ' + (j + 1) + ' · ' + Math.round(f * 100) + '%', w: snap(Number(b.w) * f, -1), target: '6–10', lo: 6, r: '8' })) },
      partials: { t: 'Lengthened partials', k: 'P', rest: 0, desc: 'Bottom-half reps at the same load, no rest', mk: (b) => [{ n: 'Partials', w: b.w, target: '4–6', lo: 4, r: '5' }] }
    };
    const ampV = (() => {
      const a = ex.amp; if (!a || ex.skipped) return { ampShow: false, amp: {} };
      const P = AMP[a.kind], base = ex.sets[lastWorkIdx]; if (!base || !P) return { ampShow: false, amp: {} }; const baseLbl = String(ex.sets.filter((x, j) => !x.warm && j <= lastWorkIdx).length);
      const status = a.status === 'planned' && base && base.done ? 'ready' : a.status;
      const setA = (o) => { this.mut(() => { Object.assign(ex.amp, o); }); };
      const stages = a.stages || P.mk(base || { w: '0' });
      const left = a.restAt ? Math.max(0, Math.ceil(P.rest - (now - a.restAt) / 1000)) : 0;
      const cur = status === 'active' ? stages[a.stage] : null;
      const unitW = (w) => w + ' ' + unit;
      const total = stages.filter(x => x.done).reduce((t, x) => t + Number(x.r), 0);
      const summary = !base ? '' : a.kind === 'myo' ? 'Activation ' + base.r + (total ? ' + ' + stages.filter(x => x.done).map(x => x.r).join(' + ') + ' = ' + (Number(base.r) + total) + ' reps' : '') + ' at ' + unitW(base.w)
        : a.kind === 'drop' ? [base.w + ' × ' + base.r].concat(stages.filter(x => x.done).map(x => x.w + ' × ' + x.r)).join(' → ')
        : '+' + total + ' lengthened partials at ' + unitW(base.w);
      const proto = stages.length + ' × ' + stages[0].target + (a.kind === 'drop' ? ' at ' + stages.map(x => x.w).join(' then ') : ' at ' + unitW(stages[0].w)) + (P.rest ? ' · ' + P.rest + ' s rest' : ' · no rest');
      const plateTxt = (w) => ex.bar ? 'Strip to ' + w + ' · ' + (plates(w).join(' + ') || 'bar only') + ' per side' : ex.db ? 'Grab the ' + w + 's' : 'Pin to ' + w;
      const act = (t, go, kind) => ({ t, go, bg: kind === 'p' ? 'var(--p)' : kind === 't' ? 'var(--pc)' : 'transparent', fg: kind === 'p' ? 'var(--op)' : kind === 't' ? 'var(--opc)' : 'var(--p)', bd: kind ? 'none' : 'inset 0 0 0 1px var(--ov)', flex: kind === 'p' ? '1' : 'none' });
      const start = () => { setA({ status: 'active', stages: P.mk(base), stage: 0, restAt: P.rest ? Date.now() : 0 }); this.setState({ rest: null, ampStop: false }); };
      const logStage = () => { const st2 = stages[a.stage]; const r = Number(st2.r); const lastOne = a.stage >= stages.length - 1;
        this.mut(() => { st2.done = true; if (a.kind === 'myo' && r < st2.lo) { a.status = 'done'; a.end = 'Ended: ' + st2.n.toLowerCase() + ' fell short of ' + st2.lo; } else if (lastOne) { a.status = 'done'; a.end = ''; } else { a.stage++; a.restAt = P.rest ? Date.now() : 0; } });
        if (lastOne || (a.kind === 'myo' && r < st2.lo)) this.setState({ rest: { at: Date.now(), dur: ex.rest, label: 'lift done' + (st.pos < st.order.length - 1 ? ' · ' + this.ex[st.order[st.pos + 1]].n + ' next' : ' · finish when ready') } }); };
      const stopWith = (why) => { setA({ status: why === 'pain' ? 'held' : 'stopped', why }); this.setState({ ampStop: false, ...(why === 'pain' ? { sheet: 'hurt' } : {}) }); };
      const look = {
        review: ['var(--s)', 'var(--os)', 'inset 0 0 0 2px var(--p)', 'Review: ' + P.t.toLowerCase() + ' after set ' + baseLbl + '?', proto, 'You added'],
        planned: ['var(--scl)', 'var(--os)', 'inset 0 0 0 1.5px var(--ov)', 'Then ' + P.t.toLowerCase(), proto, a.src === 'auto' ? 'Planned by Pursuit' : 'You added'],
        ready: ['var(--tc)', 'var(--otc)', 'none', P.t + ' ready', 'Set ' + baseLbl + ' logged: ' + base.r + ' × ' + unitW(base.w) + ' · ' + proto, a.src === 'auto' ? 'Planned' : 'Added'],
        active: ['var(--tc)', 'var(--otc)', 'none', P.t + ' · ' + (cur ? cur.n : ''), 'Stage ' + ((a.stage || 0) + 1) + ' of ' + stages.length + ' · after set ' + baseLbl, (a.stage || 0) + '/' + stages.length],
        done: ['var(--pc)', 'var(--opc)', 'none', P.t + ' done', summary + (a.end ? ' · ' + a.end : ''), '✓'],
        stopped: ['var(--sch)', 'var(--os)', 'none', P.t + ' stopped early', summary + ' · ' + ({ form: 'form broke down', time: 'out of time' }[a.why] || ''), 'Stopped'],
        held: ['var(--ec)', 'var(--oec)', 'none', P.t + ' on hold', 'Paused for a pain check. Logged stages are kept.', 'Held'],
        skipped: ['var(--sch)', 'var(--osv)', 'none', P.t + ' skipped today', 'Set ' + baseLbl + ' stays an ordinary working set.', 'Skipped'],
        unavailable: ['var(--sch)', 'var(--osv)', 'none', P.t + ' unavailable', a.reason || 'Not available for this lift.', 'Unavailable']
      }[status];
      const acts = st.ampStop && status === 'active' ? [act('Form broke', () => stopWith('form')), act('Something hurt', () => stopWith('pain')), act('Out of time', () => stopWith('time')), act('Keep going', () => this.setState({ ampStop: false }), 't')]
        : ({ review: [act('Cancel', () => { this.mut(() => { delete ex.amp; }); }), act('Add after set ' + baseLbl, () => setA({ status: 'planned' }), 'p')],
          planned: [act(a.src === 'auto' ? 'Not today' : 'Remove', () => a.src === 'auto' ? setA({ status: 'skipped', prev: 'planned' }) : this.mut(() => { delete ex.amp; }))],
          ready: [act('Skip', () => setA({ status: 'skipped', prev: 'planned' })), act('Start ' + P.t.toLowerCase(), start, 'p')],
          active: [act('Stop', () => this.setState({ ampStop: true })), act('Log ' + (cur ? cur.n.split(' · ')[0].toLowerCase() : 'stage'), logStage, 'p')],
          done: [act(st.ampOpen ? 'Hide stages' : 'Show stages', () => this.setState({ ampOpen: !st.ampOpen }))],
          stopped: [act('Resume', () => setA({ status: 'active', restAt: 0 }), 't')],
          held: [act('Pain check passed · resume', () => setA({ status: 'active', restAt: 0 }), 't')],
          skipped: [act('Undo', () => setA({ status: a.prev || 'planned' }))],
          unavailable: [act('Dismiss', () => this.mut(() => { delete ex.amp; }))] })[status];
      const showStages = ['review', 'planned', 'ready'].includes(status) ? false : status === 'done' ? !!st.ampOpen : ['active', 'stopped', 'held'].includes(status);
      return { ampShow: true, amp: {
        k: P.k, head: look[3], sub: look[4], badge: look[5], bg: look[0], fg: look[1], ring: look[2], kbg: status === 'ready' || status === 'active' ? 'var(--otc)' : 'var(--sch)', kfg: status === 'ready' || status === 'active' ? 'var(--tc)' : 'var(--os)',
        showStages, stages: stages.map((x, j) => ({ n: x.n, w: unitW(x.w), target: x.target, r: x.done ? x.r + ' reps' : (status === 'active' && j === a.stage ? 'now' : '—'), ic: x.done ? '✓' : (status === 'active' && j === a.stage ? '▸' : '·'), op: x.done || (status === 'active' && j === a.stage) ? 1 : .85, bg: status === 'active' && j === a.stage ? 'var(--veil)' : 'transparent' })),
        cur: !!cur && !st.ampStop, curN: cur ? cur.n : '', curW: cur ? unitW(cur.w) : '', curT: cur ? cur.target : '', curR: cur ? cur.r : '',
        curDn: () => cur && this.mut(() => { cur.r = String(Math.max(0, Number(cur.r) - 1)); }), curUp: () => cur && this.mut(() => { cur.r = String(Number(cur.r) + 1); }),
        restOn: !!cur && left > 0, restTxt: 'Rest ' + fmt(left) + ' · then ' + (cur ? cur.n.toLowerCase() : ''), goOn: !!cur && left === 0 && P.rest > 0,
        plateOn: !!cur && a.kind === 'drop', plateTxt: cur && a.kind === 'drop' ? plateTxt(cur.w) : '',
        stopAsk: !!st.ampStop && status === 'active',
        acts, aria: P.t + ' after set ' + baseLbl + ': ' + look[3] } };
    })();
    const ampOpenNow = !!(ex.amp && ['planned', 'review', 'active', 'stopped', 'held'].includes(ex.amp.status));
    const elig = ex.sets.map((x, j) => ({ x, j })).filter(o => !o.x.warm && !o.x.done && !o.x.drop && !o.x.ext);
    const firstW = ex.sets.find(x => !x.warm), lastDone = ex.sets.filter(x => x.done && !x.warm).slice(-1)[0];
    const wk = ex.sets.filter(x => !x.warm && !x.drop && !x.ext && Number(x.w) > 0);
    const avgW = wk.length ? Math.round(wk.reduce((t, x) => t + Number(x.w), 0) / wk.length / ex.step) * ex.step : 0;
    const avgR = wk.length ? Math.round(wk.reduce((t, x) => t + (Number(x.r) || 0), 0) / wk.length) : 0;
    const lvAvg = st.levelW == null || st.levelAvg === true;
    const lvW = st.levelW != null ? st.levelW : avgW;
    const levelV = {
      shLevel: st.sheet === 'level', openLevel: () => this.setState({ sheet: 'level', levelW: null, levelAvg: true }),
      levelNone: elig.length === 0, levelAny: elig.length > 0,
      levelPicks: [['Average', avgW, true], ['Next set', elig[0] && elig[0].x.w], ['Top set', firstW && firstW.w], ['Last logged', lastDone && lastDone.w]].filter(o => o[1]).map(([t, w, isAvg]) => { const on = isAvg ? lvAvg : (!lvAvg && Number(w) === lvW); return { t: t + ' · ' + w + (isAvg && avgR ? ' × ' + avgR : ''), on: on ? 'true' : 'false', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)', r: on ? '12px' : '999px', pick: () => this.setState({ levelW: Number(w), levelAvg: !!isAvg }) }; }),
      levelW: String(lvW), levelDn: () => this.setState({ levelW: Math.max(0, lvW - ex.step), levelAvg: false }), levelUp: () => this.setState({ levelW: lvW + ex.step, levelAvg: false }),
      levelOk: loadable(lvW), levelBad: !loadable(lvW) && elig.length > 0,
      levelRows: elig.map(o => ({ n: 'Set ' + ex.sets.filter((y, k) => !y.warm && k <= o.j).length, from: o.x.w + (lvAvg ? ' × ' + o.x.r : ''), to: String(lvW) + (lvAvg && avgR ? ' × ' + avgR + ' draft' : ''), same: Number(o.x.w) === lvW && (!lvAvg || Number(o.x.r) === avgR) ? '·' : '→' })),
      levelApply: () => { if (!elig.length || !loadable(lvW)) return; const snapS = elig.map(o => ({ o: o.x, w: o.x.w, r: o.x.r })); this.mut(() => elig.forEach(o => { o.x.w = String(lvW); if (lvAvg && avgR) o.x.r = String(avgR); })); this.setState({ sheet: null, snack: { at: Date.now(), msg: elig.length + ' sets levelled to ' + lvW + ' ' + unit + (lvAvg && avgR ? ' × ' + avgR : ''), fn: () => this.mut(() => snapS.forEach(q => { q.o.w = q.w; q.o.r = q.r; })) } }); }
    };
    const groups = {}; this.ex.forEach((e, k) => { if (e.ss) (groups[e.ss[0]] = groups[e.ss[0]] || []).push(k); });
    const pairV = { pairs: Object.keys(groups).filter(g => groups[g].length > 1).map(g => { const ks = groups[g], mode = this.ex[ks[0]].ssMode === 'seq' ? 'seq' : 'alt';
      return { t: (g === 'A' ? 'Superset ' : 'Pair ') + g + ' · ' + ks.map(k => this.ex[k].n).join(' + '), d: mode === 'seq' ? 'Finish ' + this.ex[ks[0]].n + ', then ' + this.ex[ks[1]].n + ' · normal rest' : 'Alternate sets · 20 s between, full rest after both',
        modes: [['alt', 'Alternate'], ['seq', 'One after the other']].map(([m, tt]) => ({ t: tt, on: mode === m ? 'true' : 'false', bg: mode === m ? 'var(--s)' : 'transparent', pick: () => this.mut(() => ks.forEach(k => { this.ex[k].ssMode = m; })) })),
        unpair: () => { const old = ks.map(k => [k, this.ex[k].ss, this.ex[k].ssMode]); this.mut(() => ks.forEach(k => { delete this.ex[k].ss; delete this.ex[k].ssMode; })); this.setState({ snack: { at: Date.now(), msg: 'Unpaired', fn: () => this.mut(() => old.forEach(([k, a2, m2]) => { this.ex[k].ss = a2; if (m2) this.ex[k].ssMode = m2; })) } }); } }; }) };
    const extra2 = {
      paused: !!st.paused, timerAria: st.paused ? 'Resume workout timer' : 'Pause workout timer',
      toggleTimer: () => st.paused ? this.setState({ paused: null, t0: st.t0 + (Date.now() - st.paused) }) : this.setState({ paused: Date.now() }),
      progLbl, openProg: () => sk('prog', { ret: st.sheet === 'ex' ? 'ex' : null }), openEx: () => sk('ex', { exTab: 'today', whyOpen: false, skipConfirm: false, ret: null }), shEx: st.sheet === 'ex',
      openHistQ: () => sk('ex', { exTab: 'hist', whyOpen: false, skipConfirm: false, ret: null }),
      ...(() => { const su = (ex.setup || []).filter(u => u[0] && String(u[1]).trim()); const note = (ex.note || '').trim();
        return { setupView: su.map(u => ({ k: u[0], v: u[1] })), pinHasSetup: su.length > 0, pinHasNote: !!note, pinNote: note, pinShow: su.length > 0 || !!note, pinEmpty: !st.focus && !su.length && !note,
          pinAria: su.map(u => u[0] + ' ' + u[1]).concat(note ? [note] : []).join(', ') }; })(),
      openPin: () => sk('pin', { ret: null }), shPin: st.sheet === 'pin', pinNoteRaw: ex.note || '', setPinNote: (e) => this.mut(() => { ex.note = e.target.value; }),
      setupEdit: (ex.setup || []).map((u, i, arr) => ({ k: u[0], v: u[1], rad: arr.length === 1 ? '24px' : i === 0 ? '24px 24px 8px 8px' : i === arr.length - 1 ? '8px 8px 24px 24px' : '8px',
        setK: (e) => this.mut(() => { if (ex.setup[i]) ex.setup[i][0] = e.target.value; }), setV: (e) => this.mut(() => { if (ex.setup[i]) ex.setup[i][1] = e.target.value; }), del: () => this.mut(() => { ex.setup.splice(i, 1); }) })),
      setupNone: !(ex.setup || []).length,
      setupAdd: ['Seat', 'Back pad', 'Bench', 'Rack', 'Safeties', 'Pulley', 'Grip', 'Stance', 'Custom'].filter(t => !(ex.setup || []).some(u => u[0] === t)).map(t => ({ t, go: () => this.mut(() => { ex.setup = ex.setup || []; ex.setup.push([t === 'Custom' ? 'Setting' : t, '']); }) })),
      exTabs: [['today', 'Today'], ['hist', 'History'], ['about', 'About']].map(([k, t]) => { const on = (st.exTab || 'today') === k; return { t, on: on ? 'true' : 'false', bar: on ? '56px' : '0px', go: () => this.setState({ exTab: k }) }; }),
      tabToday: (st.exTab || 'today') === 'today', tabHist: st.exTab === 'hist', tabAbout: st.exTab === 'about',
      whyOpen: !!st.whyOpen, whyAria: st.whyOpen ? 'true' : 'false', whyRot: st.whyOpen ? '90deg' : '0deg', toggleWhy: () => this.setState({ whyOpen: !st.whyOpen }),
      progDesc: PROGD[ex.style], whyText: ex.tip[0] + ' ' + ex.tip[1],
      headSub: /^Swapped/.test(ex.meta) ? ex.meta : ex.meta.split(' · ').slice(1).join(' · '), equipTxt: ex.meta,
      stats: (() => { const w = work.length ? work : ex.sets; const t0 = (ex.sets[nextWork] || w[0]).t; const reps = t0.split('@')[0].replace('+ myo', '+myo').trim(); const plans = w.map(x => Number(x.plan)).filter(x => !isNaN(x)); const lo = Math.min(...plans), hi = Math.max(...plans);
        return [{ v: reps, l: 'Reps' }, { v: (st.scale === 'rpe' ? (lo === hi ? 10 - lo : (10 - hi) + '–' + (10 - lo)) : (lo === hi ? lo : lo + '–' + hi)), l: st.scale === 'rpe' ? 'RPE' : 'RIR' }, { v: String(exWork(ex)), l: 'Sets' }, { v: fmt(ex.rest), l: 'Rest' }]; })(),
      records: (() => { let hw = 0, bs = null, be = 0; (extra.hist || []).forEach(h => h.sets.forEach(t => { const m = t.match(/^(\d+)[^@]*@ (\d+(\.\d+)?)/); if (!m) return; hw = Math.max(hw, Number(m[2])); const e = e1(m[2], m[1]); if (e > be) { be = e; bs = m[2] + '×' + m[1]; } }));
        return [{ v: hw ? hw + ' ' + unit : '—', l: 'Heaviest' }, { v: ex.best + ' ' + unit, l: 'Best e1RM' }, { v: bs || '—', l: 'Best set' }]; })(),
      trendSub: '8 sessions · ' + progLbl, trendDelta: '+' + (ex.best - Math.round(ex.best * .87)) + ' ' + unit + ' since Sep',
      trendAria: 'Estimated 1RM rose from ' + Math.round(ex.best * .87) + ' to ' + ex.best + ' over 8 sessions; goal ' + goalV,
      ...(() => { const v = [.87, .89, .93, .92, .91, .94, .96, 1].map(k => ex.best * k); const top = Math.max(goalV, ex.best) * 1.01, bot = ex.best * .84; const y = (x) => (8 + (top - x) / (top - bot) * 96).toFixed(1); const X = (i) => (10 + i * 300 / 7).toFixed(1);
        const pts = v.map((x, i) => X(i) + ',' + y(x)); return { trendPts: pts.join(' '), trendArea: 'M' + pts.join(' L') + ' L310,104 L10,104 Z',
          trendDots: v.map((x, i) => { const r = i === v.length - 1 ? 5.5 : 3; return 'M' + (Number(X(i)) - r) + ' ' + y(x) + ' a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0 a' + r + ' ' + r + ' 0 1 0 ' + (-2 * r) + ' 0'; }).join(' '),
          goalLine: 'M0 ' + y(goalV) + 'H320' }; })(), openNotes: () => sk('notes', { ret: st.sheet === 'ex' ? 'ex' : null }), openLeave: () => sk('leave'),
      shProg: st.sheet === 'prog', shWhy: st.sheet === 'why', shExMenu: st.sheet === 'exmenu', shPlat: st.sheet === 'plat', shNotes: st.sheet === 'notes', shLeave: st.sheet === 'leave',
      progOpts: Object.keys(PROG).map((k, i, a) => { const on = ex.style === k; return { t: k === 'auto' ? 'Auto · now ' + ex.autoName : PROG[k], d: PROGD[k], sel: on, on: on ? 'true' : 'false', rad: radOf(i, a.length),
        bg: on ? 'var(--p)' : 'var(--s)', fg: on ? 'var(--op)' : 'var(--os)',
        pick: () => { this.mut(() => { ex.style = k; if (k === 'linear') { const nw = nextWork >= 0 ? ex.sets[nextWork].w : null; ex.sets.forEach(x => { if (!x.warm && !x.done && nw) x.w = nw; }); } });
          this.setState({ sheet: st.ret || null, ret: null, snack: { at: Date.now(), msg: 'Progression: ' + (k === 'auto' ? 'Auto' : PROG[k]) + ' for today', fn: () => {} } }); } }; }),
      whyRows: [{ k: 'Method', v: progLbl }, { k: 'Last time', v: (ex.sets.find(x => !x.warm) || {}).l + ' · ' + ((ex.sets.find(x => !x.warm) || {}).ls || '') }, { k: 'Rule', v: ex.tip[1] }, { k: 'Today', v: nextWork >= 0 ? ex.sets[nextWork].t + ' · plan RIR ' + ex.sets[nextWork].plan : 'All sets logged' }],
      copyDiag: () => this.setState({ snack: { at: Date.now(), msg: 'Progression diagnostics copied', fn: () => {} } }),
      setsUp: () => { const wi = ex.sets.map((x, i) => i).filter(i => !ex.sets[i].warm); const src = ex.sets[wi[wi.length - 1]]; if (!src) return; this.mut(() => { ex.sets.push({ ...src, done: false, ext: false, minis: undefined, added: true, ts: 'Added today', l: '—', ls: '—' }); }); },
      setsDn: () => { const wi = ex.sets.map((x, i) => i).filter(i => !ex.sets[i].warm); const last = [...wi].reverse().find(i => !ex.sets[i].done); if (last != null) this.mut(() => { ex.sets.splice(last, 1); }); },
      goalV, goalUp: () => this.setState({ goal: { ...st.goal, [exIdx]: goalV + ex.step } }), goalDn: () => this.setState({ goal: { ...st.goal, [exIdx]: Math.max(0, goalV - ex.step) } }),
      goalTxt: ' · goal ' + goalV,
      spark: sparkVals.map((v, i) => (2 + i * 8.8).toFixed(1) + ',' + (14 - (v - sparkVals[0]) / (ex.best - sparkVals[0] || 1) * 12).toFixed(1)).join(' '),
      exActs: [
        ...(ex.sets.some(x => x.warm && !x.done) ? [{ t: 'Skip warm-ups', d: 'Mark today’s warm-ups as not needed', go: () => { this.mut(() => { ex.sets = ex.sets.filter(x => !(x.warm && !x.done)); }); this.setState({ sheet: null, sel: null }); } }] : []),
        ...(ex.id === 'inc' ? [{ t: 'Plateau options', d: 'Stalled 3 exposures', go: () => sk('plat', { ret: 'ex' }) }] : []),
        { t: 'Something hurt?', d: 'Log it, then fewer sets, swap or stop this lift', go: () => this.setState({ sheet: 'hurt', ret: null }) },
        { t: st.skipConfirm ? 'Tap again to skip for today' : 'Skip exercise for today', d: 'Stays in your program; nothing counts against it', fg: 'var(--err)',
          go: () => { if (!st.skipConfirm) return this.setState({ skipConfirm: true }); this.mut(() => { ex.skipped = true; }); this.setState({ sheet: null, skipConfirm: false, pos: Math.min(st.order.length - 1, st.pos + 1) }); } }
      ].map((a, i, arr) => ({ ...a, fg: a.fg || 'var(--os)', rad: i === arr.length - 1 ? '8px 8px 24px 24px' : '8px' })),
      tuners: [
        { t: 'Rest', d: (ex.restSet ? 'Set by you' : 'Auto') + ' · between working sets', v: fmt(ex.rest), up: () => this.mut(() => { ex.rest = Math.min(600, ex.rest + 15); ex.restSet = true; }), dn: () => this.mut(() => { ex.rest = Math.max(30, ex.rest - 15); ex.restSet = true; }) },
        { t: 'Working sets', d: 'Logged sets stay logged', v: String(exWork(ex)), up: () => extra2.setsUp(), dn: () => extra2.setsDn() },
        { t: 'Goal', d: 'Target estimated 1RM', v: String(goalV), up: () => this.setState({ goal: { ...st.goal, [exIdx]: goalV + ex.step } }), dn: () => this.setState({ goal: { ...st.goal, [exIdx]: Math.max(0, goalV - ex.step) } }) }
      ].map((u, i) => ({ ...u, rad: i === 0 ? '24px 24px 8px 8px' : '8px' })),
      platOpts: [['Keep the current plan', 'Use the existing progression method today', () => this.setState({ sheet: st.ret || null, ret: null })],
        ['Use lighter targets today', 'Remaining sets −10%. Your saved plan is unchanged.', () => { this.mut(() => ex.sets.forEach(x => { if (!x.warm && !x.done) x.w = String(Math.round(Number(x.w) * .9 / ex.step) * ex.step); })); this.setState({ sheet: null }); }],
        ['Choose an exercise variation', 'Review replacements in the swap picker', () => sk('swap', { ret: null })],
        ['Build reps with double progression', 'Switch method; review keeping it after this workout', () => { this.mut(() => { ex.style = 'double'; }); this.setState({ sheet: st.ret || null, ret: null }); }]]
        .map((o, i) => ({ t: o[0], d: o[1], go: o[2], rad: radOf(i, 4) })),
      effLbl: st.scale === 'rpe' ? 'RPE' : 'RIR', rateLbl: st.scale === 'rpe' ? 'RPE (optional)' : 'Reps left (optional)',
      scaleOpts: [['rir', 'RIR'], ['rpe', 'RPE']].map(([k, t]) => ({ t, on: st.scale === k ? 'true' : 'false', bg: st.scale === k ? 'var(--s)' : 'transparent', pick: () => this.setState({ scale: k }) })),
      repeatOpts: ['This session only', 'Repeat once'].map((t, i) => ({ t, on: st.repeat === i ? 'true' : 'false', bg: st.repeat === i ? 'var(--s)' : 'transparent', pick: () => this.setState({ repeat: i }) })),
      lastNote: ex.id === 'sq' ? 'Belt from the top set; knee felt fine.' : 'None',
      saveRoutine: () => this.setState({ routine: true }), routineLbl: st.routine ? 'Saved as routine' : 'Save as routine',
      ssSuggest: !st.ssApplied && !this.ex[1].ss, applySS: () => { this.mut(() => { this.ex[1].ss = 'B1'; this.ex[2].ss = 'B2'; }); this.setState({ ssApplied: true }); }
    };
    const layout = {
      ...extra2,
      shType: st.sheet === 'type' && !!tf,
      typeOpts: [['work', 'W', 'Working set', 'Counts toward volume and progression'], ['warm', 'Wu', 'Warm-up', 'Not counted; no RIR'], ['fail', 'F', 'To-failure set', 'Working set with a target of 0 reps in reserve']]
        .map((o, k) => { const on = curType === o[0]; return { k: o[1], t: o[2], d: o[3], sel: on, on: on ? 'true' : 'false', line: k ? '1px solid var(--schh)' : '0',
          r: on ? '12px' : '999px', bg: on ? 'var(--p)' : 'var(--sch)', fg: on ? 'var(--op)' : 'var(--os)', pick: () => setType(o[0]) }; }),
      typeCanRemove: !!(tf && tf.added), typeLocked: !!(tf && !tf.added),
      typeRemove: () => { const i = st.typeFor.i, gone = ex.sets[i]; const lbl = (rows.find(x => x.i === i) || {}).label;
        this.mut(() => { ex.sets.splice(i, 1); });
        this.setState({ sheet: null, typeFor: null, sel: null, rateFor: null, snack: { at: Date.now(), msg: 'Set ' + lbl + ' removed', fn: () => this.mut(() => { ex.sets.splice(i, 0, gone); }) } }); },
      warmGen: !st.focus && !!ex.bar && !ex.sets.some(x => x.warm) && !ex.sets.some(x => x.done) && ramp.length > 0,
      warmGenTxt: ramp.map(x => x.w + '×' + x.r).join(' · '),
      addWarm: () => { this.mut(() => { ex.sets.unshift(...ramp.map(x => ({ w: x.w, r: x.r, rir: '–', warm: true, added: true, done: false, t: x.r + ' @ ' + x.w, l: '—' }))); }); this.setState({ warmOpen: true, sel: { ex: exIdx, i: 0 } }); },
      finPre: !st.saved, finSaved: st.saved, save: () => this.setState({ saved: true, rest: null }),
      prs: String(Object.keys(prMap).length),
      celebrate: Object.keys(prMap).length ? (Object.keys(prMap).length === 1 ? 'A new PR today' : Object.keys(prMap).length + ' PRs today') : 'Workout saved',
      celebrateSub: doneAll + ' sets · ' + fmt((now - st.t0) / 1000) + ' · ' + Math.round(vol).toLocaleString('en-US') + ' lb moved',
      prList: Object.keys(prMap).map(n => ({ n, t: 'e1RM ' + prMap[n] })),
      wide, narrow: !wide, restX: wide ? 'max(12px, calc(50% - 390px))' : '12px', rootW: wide ? '1280px' : '390px', rootH: wide ? '800px' : '844px',
      mainMax: wide ? '780px' : '100%', mainTop: wide ? '28px' : '10px', footPad: wide ? '12px 24px 16px' : '10px 12px 18px',
      shX: wide ? 'calc(50% - 300px)' : '0', shB: wide ? '40px' : '0', shR: wide ? '28px' : '28px 28px 0 0', shMax: wide ? '720px' : '760px',
      shAdd: st.sheet === 'add', openAdd: () => this.setState({ sheet: 'add' }),
      addTypes: [
        { k: 'W', t: 'Working set', d: lastWork ? 'Copy of the last set · ' + lastWork.r + ' × ' + lastWork.w : '', tint: 'var(--pc)', tfg: 'var(--opc)',
          pick: () => addAt(lastWorkIdx + 1, { ...lastWork, done: false, ext: false, minis: undefined, ts: 'Added', ls: '—', l: '—', rir: '', t: lastWork.t.replace(/ \+ myo/, '') }) },
        { k: 'Wu', t: 'Warm-up', d: 'Before your first working set · 5 × ' + round(Number((ex.sets[firstWorkIdx] || lastWork).w) * 0.6), tint: 'var(--sch)', tfg: 'var(--os)',
          pick: () => { const nw = Number(round(Number((ex.sets[firstWorkIdx] || lastWork).w) * 0.6)); const at = ex.sets.findIndex(x => !x.warm || Number(x.w) > nw); addAt(at < 0 ? ex.sets.length : at, { w: round(Number((ex.sets[firstWorkIdx] || lastWork).w) * 0.6), r: '5', rir: '–', warm: true, done: false, t: '5 @ ' + round(Number((ex.sets[firstWorkIdx] || lastWork).w) * 0.6), l: '—' }); } },
        ...['myo', 'drop', 'partials'].map(k => ({ k: AMP[k].k, t: AMP[k].t + ' after the last set', d: AMP[k].desc + (ex.amp && ex.amp.status !== 'skipped' && ex.amp.kind !== k ? ' · replaces ' + AMP[ex.amp.kind].t.toLowerCase() : ''), tint: 'var(--tc)', tfg: 'var(--otc)',
          pick: () => { this.mut(() => { ex.amp = ex.ampNo && ex.ampNo[k] ? { kind: k, src: 'manual', status: 'unavailable', reason: ex.ampNo[k] } : { kind: k, src: 'manual', status: 'review' }; }); this.setState({ sheet: null, ampStop: false }); } }))
      ]
    };
    return {
      ...layout, deadOn: !!st.deadMsg, deadMsg: st.deadMsg || '', deadHide: () => this.setState({ deadMsg: '' }), dead0: () => this.setState({ deadMsg: "Search the library and add a lift to today only; your program doesn't change." }), 
      ...extra, ...ampV, ...levelV, ...pairV,
      wLbl: (ex.bw ? 'Assist · ' : 'Weight · ') + unit,
      saveBanner: !!(this.props.saveFail && !st.retried), retrySave: () => this.setState({ retried: true, snack: { at: Date.now(), msg: 'Saved', fn: null } }),
      recoverBanner: !!(this.props.recovered && !st.recoverOk), dismissRecover: () => this.setState({ recoverOk: true }),
      ex, unit, step: ex.step + ' ' + unit, elapsed: fmt(((st.paused || now) - st.t0) / 1000),
      pos: st.pos + 1, total: st.order.length, doneAll, workAll, sessPct: (doneAll / workAll * 100) + '%', sessWave: wv(358, doneAll / workAll), sideWave: wv(272, doneAll / workAll),
      rail: st.order.map((k, p) => { const e = this.ex[k], sel = p === st.pos, fin = exDone(e) === exWork(e);
        return { n: e.n, ss: e.ss || '', tag: e.ss || String(p + 1), wr: sel ? '20px' : '28px', ring: e.ss ? 'inset 0 0 0 2px var(--otc)' : 'none', cnt: e.skipped ? 'skipped' : exDone(e) + '/' + exWork(e), sel: sel ? 'true' : 'false', r: sel ? '14px' : '999px',
          bg: sel ? 'var(--p)' : (fin ? 'var(--pc)' : 'var(--sch)'), fg: sel ? 'var(--op)' : (fin ? 'var(--opc)' : 'var(--os)'), go: () => go(p) }; }),
      coach, sets, refLabel: st.last ? 'Last' : 'Target',
      warmCollapsed: hideWarm, warmTxt: warmN + ' warm-ups done', expandWarm: () => this.setState({ warmOpen: true }),
      tP: st.last ? 'false' : 'true', lP: st.last ? 'true' : 'false', tBg: st.last ? 'transparent' : 'var(--pc)', lBg: st.last ? 'var(--pc)' : 'transparent',
      showTarget: () => this.setState({ last: false }), showLast: () => this.setState({ last: true }),
      addSet: () => { this.mut(() => { const work = ex.sets.filter(s => !s.warm), src = work[work.length - 1] || ex.sets[ex.sets.length - 1];
        ex.sets.push({ ...src, added: true, done: false, ext: false, ts: 'Added', ls: '—', l: '—' }); }); this.setState({ sel: { ex: exIdx, i: ex.sets.length - 1 } }); },
      theme: st.dark ? 'dk' : 'lt', grip: st.gripOn ? 'grip' : '',
      exDone: exDone(ex), exWork: exWork(ex), ringDash: (exWork(ex) ? exDone(ex) / exWork(ex) * 119.4 : 0).toFixed(1) + ' 119.4',
      ssTxt: ex.ss ? 'Superset ' + ex.ss[0] + ' · ' + ex.ss + ' with ' + this.ex.find(e => e !== ex && e.ss && e.ss[0] === ex.ss[0]).n + ' · 20 s between, ' + fmt(ex.rest) + ' after the pair' : '',
      liftDone: exWork(ex) > 0 && exDone(ex) === exWork(ex) && st.pos < st.order.length - 1 && !ampOpenNow, showCoach: !st.focus && !(exWork(ex) > 0 && exDone(ex) === exWork(ex) && st.pos < st.order.length - 1 && !ampOpenNow),
      doneSummary: (() => { const w = ex.sets.filter(x => !x.warm && x.done); const top = w.reduce((a, x) => e1(x.w, x.r) > e1(a.w, a.r) ? x : a, w[0] || { w: 0, r: 0 });
        return w.length + ' sets · best ' + top.r + ' × ' + top.w + (e1(top.w, top.r) > ex.best ? ' · new e1RM ' + e1(top.w, top.r) : ''); })(),
      doneCta: st.pos < st.order.length - 1 ? 'Next · ' + this.ex[st.order[st.pos + 1]].n : '',
      restBig: !!rest && !st.restMin, restMini: !!rest && st.restMin, restCollapse: () => this.setState({ restMin: true }), restExpand: () => this.setState({ restMin: false }),
      restDash: rest ? (Math.min(1, Math.max(0, 1 - left / rest.dur)) * 69.1).toFixed(1) + ' 69.1' : '0 69.1',
      restBottom: snackOn ? '148px' : '92px',
      snack: snackOn, snackMsg: snackOn ? st.snack.msg : '', undo: () => { if (st.snack) st.snack.fn(); this.setState({ snack: null }); },
      shOpts: st.sheet === 'opts', openOpts: () => this.setState({ sheet: 'opts' }),
      notFocus: !st.focus, focusOn: st.focus, exitFocus: () => this.setState({ focus: false }),
      optRows: [['focus', 'Focus mode', 'Only the set you are on and the one after it'], ['dark', 'Dark gym mode', 'Dark logger only; your theme elsewhere stays as set'], ['gripOn', 'Large controls', 'Bigger weight, rep and log targets for sweaty hands'], ['wake', 'Keep screen on', 'Holds a wake lock while this workout is open']]
        .map((o, k) => { const on = o[0] === 'wake' ? true : !!st[o[0]]; return { t: o[1], d: o[2], on: on ? 'true' : 'false', line: k ? '1px solid var(--schh)' : '0',
          track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)', thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px',
          flip: () => { if (o[0] !== 'wake') this.setState({ [o[0]]: !st[o[0]] }); } }; }),
      resting: !!rest, restTxt: over ? '+' + fmt(-left) : fmt(left), restPct: rest ? Math.min(100, (1 - left / rest.dur) * 100) + '%' : '0%',
      restLabel: over ? 'REST DONE · ' + rest.label : 'REST · ' + (rest ? rest.label : ''), restBg: over ? 'var(--otc)' : 'var(--p)', mainPad: rest && !st.restMin ? '128px' : (rest || snackOn ? '72px' : '16px'), skipLbl: over ? 'Dismiss' : 'Skip',
      restPlus: () => this.setState({ rest: { ...rest, dur: rest.dur + 15 } }), restMinus: () => this.setState({ rest: { ...rest, dur: Math.max(15, rest.dur - 15) } }),
      skipRest: () => this.setState({ rest: null }),
      prev: () => st.pos > 0 && go(st.pos - 1), prevFg: st.pos > 0 ? 'var(--os)' : 'var(--dis)',
      next: () => st.pos < st.order.length - 1 && go(st.pos + 1),
      nextLbl: st.pos < st.order.length - 1 ? 'Next · ' + this.ex[st.order[st.pos + 1]].n : 'Last exercise',
      finLbl: allDone ? 'Finish' : 'Finish early', finBg: allDone ? 'var(--p)' : 'var(--sch)', finFg: allDone ? 'var(--op)' : 'var(--os)',
      lineup: st.lineup, openLineup: () => this.setState({ lineup: true }), closeLineup: () => this.setState({ lineup: false }),
      lineList: st.order.map((k, p) => { const e = this.ex[k];
        return { i: p + 1, n: e.n, cnt: exDone(e) + '/' + exWork(e), st: p === st.pos ? 'current' : (exDone(e) === exWork(e) ? 'done' : (exDone(e) ? 'started' : 'up next')),
          bg: p === st.pos ? 'var(--pc)' : 'var(--s)', go: () => { go(p); this.setState({ lineup: false }); },
          up: () => move(p, -1), down: () => move(p, 1), upFg: p ? 'var(--os)' : 'var(--dis)', dnFg: p < st.order.length - 1 ? 'var(--os)' : 'var(--dis)',
          pairTxt: e.ss ? e.ss : st.pairFrom == null ? 'Pair' : st.pairFrom === k ? 'Cancel' : 'With this', pairAria: e.ss ? e.n + ' is in pair ' + e.ss : st.pairFrom == null ? 'Pair ' + e.n + ' with another exercise' : st.pairFrom === k ? 'Cancel pairing' : 'Pair with ' + e.n,
          pbg: e.ss ? 'var(--tc)' : st.pairFrom === k ? 'var(--p)' : st.pairFrom != null ? 'var(--pc)' : 'var(--sch)', pfg: e.ss ? 'var(--otc)' : st.pairFrom === k ? 'var(--op)' : st.pairFrom != null ? 'var(--opc)' : 'var(--os)',
          pair: () => { if (e.ss) return; if (st.pairFrom == null) return this.setState({ pairFrom: k }); if (st.pairFrom === k) return this.setState({ pairFrom: null }); const used = this.ex.map(x => x.ss && x.ss[0]).filter(Boolean); const L = 'ABCDEFG'.split('').find(c => !used.includes(c)); const a1 = this.ex[st.pairFrom]; if (!a1 || a1 === e) return this.setState({ pairFrom: null });
            this.mut(() => { a1.ss = L + '1'; e.ss = L + '2'; a1.ssMode = 'alt'; e.ssMode = 'alt'; }); this.setState({ pairFrom: null, snack: { at: Date.now(), msg: 'Paired ' + a1.n + ' with ' + e.n, fn: () => this.mut(() => { delete a1.ss; delete e.ss; delete a1.ssMode; delete e.ssMode; }) } }); } }; }),
      pairHint: !!this.ex[st.pairFrom], pairHintTxt: this.ex[st.pairFrom] ? 'Pick the exercise to pair with ' + this.ex[st.pairFrom].n + '. Sets can differ; choose alternate or one after the other next.' : ''
    };
  }
}
