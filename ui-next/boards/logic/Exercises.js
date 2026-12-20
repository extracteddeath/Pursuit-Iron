// GENERATED demo logic from Exercises.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { f: 'All', sel: -1, q: '' }; }
  _rv() {
    const { f, sel } = this.state;
    const all = [
      { n:'Back Squat', m:'Quads · glutes · Barbell', g:'Legs', ab:'SQ', today:true, fav:true, e1:'304', top:'245', plan:'2×/wk' },
      { n:'Chest-Supported Row', m:'Upper back · lats · Dumbbell', g:'Back', ab:'RW', today:true, fav:false, e1:'124', top:'95', plan:'2×/wk' },
      { n:'Incline DB Press', m:'Upper chest · front delts · Dumbbell', g:'Chest', ab:'IP', today:true, fav:false, e1:'93', top:'70', plan:'2×/wk' },
      { n:'Bench Press', m:'Chest · triceps · Barbell', g:'Chest', ab:'BP', today:false, fav:true, e1:'232', top:'215', plan:'2×/wk' },
      { n:'Lat Pulldown', m:'Lats · Cable · wide or close grip', g:'Back', ab:'LP', today:false, fav:false, e1:'188', top:'160', plan:'1×/wk' },
      { n:'Romanian Deadlift', m:'Hamstrings · glutes · Barbell', g:'Legs', ab:'RD', today:true, fav:false, e1:'279', top:'225', plan:'2×/wk' },
      { n:'Cable Lateral Raise', m:'Side delts · Cable', g:'Shoulders', ab:'LR', today:true, fav:false, e1:'31', top:'20', plan:'2×/wk' },
      { n:'Reverse Wrist Curl', m:'Forearms · extension · Dumbbell', g:'Arms', ab:'WC', today:true, fav:false, e1:'47', top:'30', plan:'1×/wk' },
      { n:'Hammer Curl', m:'Brachialis · Dumbbell', g:'Arms', ab:'HC', today:false, fav:false, e1:'61', top:'45', plan:'1×/wk' }
    ];
    const fl = ['All', 'Recent', 'Favorites', 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms'];
    const qq = this.state.q.trim().toLowerCase();
    const vis = all.filter(x => (f === 'All' || (f === 'Recent' ? ['Back Squat', 'Bench Press', 'Lat Pulldown', 'Romanian Deadlift', 'Chest-Supported Row'].includes(x.n) : (f === 'Favorites' ? x.fav : x.g === f))) && (!qq || (x.n + ' ' + x.m).toLowerCase().includes(qq)));
    const tints = ['var(--pc)', 'var(--tc)', 'var(--sch)'];
    return {
      filters: fl.map(l => ({ l, p: l === f ? 'true' : 'false', r: l === f ? '12px' : '999px', bg: l === f ? 'var(--p)' : 'var(--sch)', fg: l === f ? 'var(--op)' : 'var(--os)', pick: () => this.setState({ f: l }) })),
      q: this.state.q, search: (e) => this.setState({ q: e.target.value }), empty: vis.length === 0,
      countTxt: qq ? vis.length + (vis.length === 1 ? ' match' : ' matches') : (vis.length + (f === 'All' ? 241 : 0)) + ' in Home gym',
      list: vis.map((x, i) => ({ ...x, tint: tints[i % 3], open: () => this.setState({ sel: all.indexOf(x) }) })),
      sheet: sel >= 0, sel: sel >= 0 ? all[sel] : all[0],
      close: () => this.setState({ sel: -1 })
    };
  }
  renderVals() { return { ...this._rv(), deadOn: !!(this.state && this.state.deadMsg), deadMsg: (this.state && this.state.deadMsg) || '', deadHide: () => this.setState({ deadMsg: '' }), dead0: () => this.setState({ deadMsg: 'Opens Custom exercise with the name filled in: pick muscles, equipment and increment.' }), dead1: () => this.setState({ deadMsg: 'Opens Custom exercise: name, primary and secondary muscles, equipment, load increment.' }), dead2: () => this.setState({ deadMsg: 'Variant A selected: history, records and e1RM shown for Barbell only.' }), dead3: () => this.setState({ deadMsg: 'Variant B selected: Smith machine has its own history and records.' }), dead4: () => this.setState({ deadMsg: "Opens this lift's full history: sessions, records and the e1RM chart." }), dead5: () => this.setState({ deadMsg: 'Added to favourites. Favourites are never swapped by Auto Coach.' }), dead6: () => this.setState({ deadMsg: "Never suggest: the builder and Auto Coach won't pick this lift. Existing plans keep it until you swap it." }),  theme: this.props.dark ? 'dk' : 'lt' }; }
}
