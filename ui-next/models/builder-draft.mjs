// In-progress definitive builder intent; no persisted review authority.
import {createDefinitiveDraftState,openDefinitiveDraftStore} from './definitive-draft-store.mjs';
const holder=createDefinitiveDraftState();
export const builderDraft=holder.draft;
export const resetBuilderDraft=()=>holder.reset();
export const configureBuilderDraft=options=>holder.configure(options?openDefinitiveDraftStore(options):null);
// Advanced fields map one-to-one onto normalizeBuilderChoices fields.
export const ADV_DEFAULTS=Object.freeze({spreadSessions:true,forearmsOnLower:true,blockWeeks:null,volumeApproach:'balanced',barbellCap:2,allowSupersets:true,automaticPairing:'none',
    allowBodyweight:true,allowTricepsOnLower:true,strengthStyle:'top_backoff',includeWarmups:true,equipment:'full',
    weeklyVolumeRamp:'standard',maximumAccessorySets:null,liveAdjustmentEnabled:false,adaptiveRestEnabled:false,readinessMode:'off'});
export const EQUIPMENT_PRESETS=Object.freeze({
    full:{label:'Full gym',list:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands','pullup_bar']},
    standard:{label:'Commercial basics',list:['barbell','bench','rack','dumbbell','machine','cable']},
    home:{label:'Home · barbell + dumbbells',list:['barbell','bench','rack','dumbbell','pullup_bar']},
    dumbbell:{label:'Dumbbells + bench',list:['dumbbell','bench']}
});
