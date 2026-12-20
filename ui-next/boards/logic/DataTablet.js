// GENERATED demo logic from DataTablet.dc.html (reference only).
import {DCLogic} from "../../tools/dclogic.js";
export const PROPS={"dark":{"editor":"boolean","default":false},"$preview":{"width":1280,"height":800}};

export default class Component extends DCLogic {
  constructor(p){ super(p); this.state = { bk: false, restoreOpen: false, restored: false, eng: 'pending', test: 0 }; }
  _rv() {
    const S = this.state, set = (o) => this.setState(o);
    return {
      bkTitle: S.bk ? 'Backed up just now' : 'Last backup 2 days ago', bkCta: S.bk ? 'Back up again' : 'Back up now', backup: () => set({ bk: true }),
      restoreOpen: S.restoreOpen, openRestore: () => set({ restoreOpen: !S.restoreOpen }), restored: S.restored,
      doRestore: () => set({ restoreOpen: false, restored: true }), undoRestore: () => set({ restored: false }),
      engPending: S.eng === 'pending', engTitle: S.eng === 'pending' ? 'Update ready' : 'Up to date',
      engSub: S.eng === 'pending' ? 'See what changes for SekuFit Cycle before it applies' : 'Applied today · your edits and history kept',
      rollback: () => set({ eng: S.eng === 'rolled' ? 'pending' : 'rolled' }), rbSub: S.eng === 'rolled' ? 'Rolled back; the update waits for review' : 'Return to the engine you used before an update', rbCta: S.eng === 'rolled' ? 'Rolled back' : 'Roll back',
      runTest: () => set({ test: 2 }), testCta: S.test ? 'Run again' : 'Run', testSub: S.test ? 'Checked 3 programs and 142 workouts' : 'Every prescribed set against your gym and history',
      testRows: S.test ? [{ t: 'Every set loadable with your plates', c: 'var(--p)' }, { t: 'No week skips a movement pattern', c: 'var(--p)' }, { t: 'Forearms below MEV in Full Body C · suggestion in Coach', c: '#C9A35A' }] : []
    };
  }
  renderVals() { return { ...this._rv(), deadOn: !!(this.state && this.state.deadMsg), deadMsg: (this.state && this.state.deadMsg) || '', deadHide: () => this.setState({ deadMsg: '' }),  theme: this.props.dark ? 'dk' : 'lt' }; }
}
