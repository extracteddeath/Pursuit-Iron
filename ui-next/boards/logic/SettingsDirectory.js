// GENERATED demo logic from SettingsDirectory.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { toast: '' }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o), q = (S.q || '').toLowerCase();
    const G = [['Training', [['Schedule', 'Fixed days or in order · move or skip', 'calendar days week'], ['Auto Coach', 'What proposals may change · history', 'coach permissions'], ['Coaching mode', 'Fixed program or continuous', 'auto coach mode'], ['Training maxes', 'Percentage lifts', 'tm 531 percent max']]],
      ['Equipment', [['Gyms and equipment', 'Units, increments, machines', 'gym plates kg lb units'], ['Custom exercises', 'Create or archive', 'exercise custom']]],
      ['You', [['Bodyweight and measurements', 'Weigh-ins, sites', 'weight body'], ['Strength standards', 'Sex, age, bodyweight for scores', 'standards score'], ['Injury journal', 'Report, protect, resolve', 'pain injury']]],
      ['App', [['Theme', 'Colour and dark mode', 'dark colour color'], ['Data and backup', 'Backup, restore, CSV', 'export import csv backup'], ['Reminders', 'On the phone app', 'notify reminder', 'phone'], ['Health data', 'On the phone app', 'sleep hr health', 'phone']]]];
    const groups = G.map(([t, rows]) => ({ t, rows: rows.filter(r => !q || (r[0] + ' ' + r[1] + ' ' + r[2]).toLowerCase().includes(q)).map((r, i) => ({ t: r[0], d: r[1], tag: r[3] || '', line: i ? '1px solid var(--schh)' : '0', go: () => set({ toast: 'Opens ' + r[0] }) })) })).filter(g => g.rows.length);
    return { toastOn: !!S.toast, toast: S.toast || '', hideToast: () => set({ toast: '' }), q: S.q || '', setQ: (e) => set({ q: e.target.value }), groups, none: !groups.length, noneT: 'Nothing matches "' + (S.q || '') + '".' };
  }
  renderVals() { return { ...this._rv(), theme: this.props.dark ? 'dk' : 'lt' }; }
}
