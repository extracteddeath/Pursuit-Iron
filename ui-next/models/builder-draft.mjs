// In-progress definitive builder intent; no persisted review authority.
import {createDefinitiveDraftState,openDefinitiveDraftStore} from './definitive-draft-store.mjs';
const holder=createDefinitiveDraftState();
export const builderDraft=holder.draft;
export const resetBuilderDraft=()=>holder.reset();
export const configureBuilderDraft=options=>holder.configure(options?openDefinitiveDraftStore(options):null);
// Advanced defaults and equipment presets are the shared engine's.
export {ADV_DEFAULTS,EQUIPMENT_PRESETS} from '../../rewrite-engine/builder-request.mjs';
