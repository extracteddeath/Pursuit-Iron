// Injury area matching for catalog lifts: which body parts each lift loads,
// in the injury journal's vocabulary. Shared by the injury review and by
// workout issuance (planned amplifiers skip a lift with an active injury).
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {INJURY_REGIONS,readInjuryJournal} from './injury-journal.mjs';

const parts=new Set(Object.values(INJURY_REGIONS).flat());
const key=x=>typeof x==='string'&&x.length>0&&x.length<=160;
const fail=reason=>({status:'injury_catalog_unresolved',reason});
const mapMuscle={front_delts:'shoulders',side_delts:'shoulders',rear_delts:'shoulders',core:'abs'};
function backPart(ex){
    if(['lats','upper_back','lower_back'].includes(ex.legacyPart))return ex.legacyPart;
    if(['lats','upper_back','lower_back'].includes(ex.legacySubregion))return ex.legacySubregion;
    if(['vertical_pull','shoulder_extension'].includes(ex.movementFamily))return 'lats';
    if(ex.movementFamily==='horizontal_pull')return 'upper_back';
    return null;
}
// Legacy area matching used the catalog's primary/secondary muscle list.
// Preserve explicit legacy parts; map reviewed canonical muscle metadata
// to that same vocabulary. No injury risk score inferred from fatigue
// points, no automatic restrictions based on anatomical guesswork.
export function compileInjuryCatalogProjection(catalog=EXERCISES){
    if(!Array.isArray(catalog)||catalog.length>10000||catalog.some(ex=>!key(ex?.id))||
        new Set(catalog.map(ex=>ex.id)).size!==catalog.length)return fail('INVALID_OR_DUPLICATE_INJURY_CATALOG');
    const entries=[],unknownExerciseIds=[];
    for(const ex of catalog){
        const mapped=new Set();
        if(parts.has(ex.legacyPart))mapped.add(ex.legacyPart);
        if(!ex.muscles||typeof ex.muscles!=='object'||Array.isArray(ex.muscles)){
            unknownExerciseIds.push(ex.id);continue;
        }
        let incomplete=false;
        for(const [muscle,credit] of Object.entries(ex.muscles)){
            if(!credit||!['primary','secondary','minor'].includes(credit.role)||typeof credit.credit!=='number'||
                !Number.isFinite(credit.credit)||credit.credit<=0||credit.credit>1){incomplete=true;break;}
            if(credit.role==='minor')continue;
            const part=muscle==='back'?backPart(ex):Object.hasOwn(mapMuscle,muscle)?mapMuscle[muscle]:muscle;
            if(!parts.has(part)){incomplete=true;continue;}
            mapped.add(part);
        }
        // Incomplete metadata is visible as unknown, rather than
        // silently certifying that an unrecognized area is unaffected.
        if(incomplete||!mapped.size){unknownExerciseIds.push(ex.id);continue;}
        entries.push([ex.id,[...mapped].sort()]);
    }
    return {status:'injury_catalog_ready',policyVersion:'canonical-injury-parts-v1',
        exerciseParts:Object.fromEntries(entries),unknownExerciseIds:unknownExerciseIds.sort(),
        areaMatchingIsNotDiagnosis:true};
}

let cached=null;
// A planned drop set, myo-reps, rest-pause or lengthened partials is skipped on a lift
// whose area has an active injury report (Haiden, Dec 29). Straight sets stay; the lift's
// own extra sets come back once the report is cleared. Unknown areas are not matched.
export function injuryAmplifierHold(workspace,exerciseId,type){
    const journal=readInjuryJournal(workspace);
    if(journal.status!=='injury_journal_ready'||!journal.active.length)return null;
    cached??=compileInjuryCatalogProjection();
    const lift=cached.status==='injury_catalog_ready'?cached.exerciseParts[exerciseId]:null;
    if(!lift)return null;
    const ids=journal.active.filter(x=>(INJURY_REGIONS[x.report.region]??[x.report.part]).some(p=>lift.includes(p))).map(x=>x.id).sort();
    return ids.length?{policyVersion:'injury-amplifier-hold-v1',type,injuryEventIds:ids}:null;
}
