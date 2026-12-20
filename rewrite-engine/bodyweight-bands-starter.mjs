import {catalogExerciseEligible} from './catalog-contract.mjs';
import {floorGluteBridgeDefinition} from './catalog-revision.mjs';

// One physical eligibility contract for source audit, detached execution
// and (only after real catalog acceptance) editable gallery defaults.
// A movement's legacy equipment tag alone is not sufficient.
const BODYWEIGHT_IDS=new Set(['pushup','pike-pushup','diamond-pushup','bw-squat','bw-lunge','bw-calf',
    'serratus-pushup','bodyweight_crunch','bodyweight-reverse-nordic','prone-rear-delt-raise','bodyweight-doorway-row',
    'doorway-biceps-curl','bodyweight-floor-glute-bridge']);
const BAND_IDS=new Set(['band-curl','banded-tib-raise','band-ulnar-dev','lateral-walk','band-leg-curl','spanish-squat',
    'band-pulldown','rear-band-pull-apart','band-good-morning','band-hip-thrust','band-adduction','band-abduction',
    'bands-face-pull','bands-squat','bands-tricep-ext','bands-chest-press','band_lateral_raise']);
export function bodyweightBandsMovementMode(ex){
    if(!ex||ex.flags?.barbell!==false||!Array.isArray(ex.equipment)||ex.equipment.length!==1)return null;
    if(ex.id==='bodyweight-floor-glute-bridge'&&JSON.stringify(ex)!==JSON.stringify(floorGluteBridgeDefinition()))return null;
    if(BODYWEIGHT_IDS.has(ex.id)&&ex.flags.bodyweight===true&&ex.equipment[0]==='bodyweight')return 'bodyweight';
    if(BAND_IDS.has(ex.id)&&ex.flags.bodyweight===false&&ex.equipment[0]==='bands')return 'external_load';
    return null;
}
export function bodyweightBandsStarterAudit(catalog){
    if(!Array.isArray(catalog)||new Set(catalog.map(e=>e?.id)).size!==catalog.length)return null;
    const bridge=catalog.find(e=>e.id==='bodyweight-floor-glute-bridge');
    if(bridge&&bodyweightBandsMovementMode(bridge)!=='bodyweight')return null;
    return {floorBridgeAvailable:!!bridge,
        excludedExerciseIds:catalog.filter(ex=>catalogExerciseEligible(ex,new Set(['bands']),true,new Set())&&!bodyweightBandsMovementMode(ex)).map(e=>e.id).sort(),
        setupDisclosure:'Requires resistance bands, a safe secure band anchor at the appropriate height, a stable load-bearing doorway or support for rows, and floor space. Confirm your setup and actual band options before training. Band resistance changes with stretch; the recorded load is a nominal resistance, not constant measured force.'};
}
