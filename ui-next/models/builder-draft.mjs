// The builder's in-progress choices, shared by the Builder and BuilderAdvanced
// routes so moving between them keeps the draft. In memory only: a reload
// starts a new draft (the engine's builder draft store is not wired yet).
export const builderDraft={state:null,adv:{},lifts:null,equip:null,blocks:null};
export function resetBuilderDraft(){builderDraft.state=null;builderDraft.adv={};builderDraft.lifts=null;builderDraft.equip=null;builderDraft.blocks=null;}
// Advanced fields map one-to-one onto normalizeBuilderChoices fields.
export const ADV_DEFAULTS=Object.freeze({blockWeeks:null,volumeApproach:'balanced',barbellCap:2,allowSupersets:true,automaticPairing:'none',
    allowBodyweight:true,allowTricepsOnLower:true,strengthStyle:'top_backoff',includeWarmups:true,equipment:'full',
    weeklyVolumeRamp:'standard',maximumAccessorySets:null,liveAdjustmentEnabled:false,adaptiveRestEnabled:false});
export const EQUIPMENT_PRESETS=Object.freeze({
    full:{label:'Full gym',list:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands','pullup_bar']},
    standard:{label:'Commercial basics',list:['barbell','bench','rack','dumbbell','machine','cable']},
    home:{label:'Home · barbell + dumbbells',list:['barbell','bench','rack','dumbbell','pullup_bar']},
    dumbbell:{label:'Dumbbells + bench',list:['dumbbell','bench']}
});
