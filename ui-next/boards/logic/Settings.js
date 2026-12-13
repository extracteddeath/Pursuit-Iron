// GENERATED demo logic from Settings.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":390,"height":844}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { theme: 0, sw: { dark: !!p.dark, comfort: false, wake: true, adapt: true, pm: false } }; }
  _rv() {
    const { theme, sw } = this.state;
    const tg = (k, t, d, i) => {
      const on = sw[k];
      return { t, d, on: on ? 'true' : 'false', line: '0',
        track: on ? 'var(--p)' : 'var(--schh)', bord: on ? 'none' : 'inset 0 0 0 2px var(--ol)',
        thumb: on ? 'var(--op)' : 'var(--ol)', size: on ? '24px' : '16px', x: on ? '24px' : '8px',
        flip: () => this.setState({ sw: { ...sw, [k]: !on } }) };
    };
    const th = [['Ember', '#8F4C38'], ['Rose', '#FF6B8A'], ['Patrol', '#2563EB'], ['Wallpaper', 'conic-gradient(from 200deg,#8F4C38,#7A5A12,#006A6A,#65558F,#8F4C38)']];
    return {
      themes: th.map((t, i) => ({ n: t[0], c: t[1], on: i === theme ? 'true' : 'false', r: i === theme ? '16px' : '28px',
        ring: i === theme ? '0 0 0 3px var(--scl), 0 0 0 5px var(--os)' : 'none', pick: () => this.setState({ theme: i }) })),
      look: [tg('dark', 'Dark theme', 'Follow system when off', 0), tg('comfort', 'Comfort motion', 'Replaces springs and morphs with instant changes', 1)],
      work: [
        tg('wake', 'Keep screen on', 'While a workout is open', 0),
        tg('adapt', 'Adaptive rest', 'Suggest rest from your actual sets', 1),
        tg('pm', '+/− weight entry', 'Steppers instead of the keyboard', 2)
      ],
      dirs: [
        { t: 'Theme', d: '20 palettes from 1111 · light, dark, wallpaper colours', href: 'Themes.dc.html', line: '0' },
        { t: 'All settings', d: 'Search every setting by name', href: 'SettingsDirectory.dc.html', line: '0' },
        { t: 'Units and rounding', d: 'lb · 5 lb barbell steps · 2.5 lb dumbbells', href: 'Gyms.dc.html', line: '0' },
        { t: 'Gyms and equipment', d: 'Home gym active · plates, bars, machines', href: 'Gyms.dc.html', line: '0' },
        { t: 'Schedule', d: 'Flexible order · weekdays pinned in Plan', href: 'Schedule.dc.html', line: '0' },
        { t: 'Reminders', d: 'Training days at 6:00 PM · backup weekly', href: 'Reminders.dc.html', line: '0' },
        { t: 'Health data', d: 'Health Connect · sleep, resting heart rate, weight', href: 'HealthData.dc.html', line: '0' },
        { t: 'Rest timer and alerts', d: 'Defaults by lift type · sound and vibration', href: 'Reminders.dc.html', line: '0' },
        { t: 'Coaching', d: 'Auto Coach permissions and queued preferences', href: 'CoachModes.dc.html', line: '0' },
        { t: 'Data, backup and engine', d: 'Encrypted backup · CSV · engine updates · self-check', href: 'Data.dc.html', line: '0' },
        { t: 'Injury journal', d: '1 active', href: 'Injuries.dc.html', line: '0' },
        { t: 'Run setup again', d: 'Restore, upgrade or start fresh', href: 'Onboarding.dc.html', line: '0' },
        { t: 'Help and about', d: 'Changelog · version · offline help', href: 'Search.dc.html', line: '0' }
      ]
    };
  }
  renderVals() { return { ...this._rv(), theme: this.state.sw.dark ? 'dk' : 'lt' }; }
}
