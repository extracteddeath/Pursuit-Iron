import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {INJURY_REGIONS,reviewInjuryRestrictions} from './injury-journal.mjs';
import {reviewInjuryAdjustment,commitInjuryAdjustment} from './injury-adjustment.mjs';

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
export function reviewCatalogInjuryRestrictions(workspace){
    const projection=compileInjuryCatalogProjection();
    if(projection.status!=='injury_catalog_ready')return projection;
    return reviewInjuryRestrictions(workspace,projection.exerciseParts);
}
export async function reviewCatalogInjuryAdjustment(workspace,request){
    const projection=compileInjuryCatalogProjection();
    if(projection.status!=='injury_catalog_ready')return projection;
    return reviewInjuryAdjustment(workspace,request,projection.exerciseParts);
}
export async function commitCatalogInjuryAdjustment(store,args){
    const projection=compileInjuryCatalogProjection();
    if(projection.status!=='injury_catalog_ready')return projection;
    return commitInjuryAdjustment(store,{...structuredClone(args),exerciseParts:projection.exerciseParts});
}
