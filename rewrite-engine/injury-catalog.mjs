import {reviewInjuryRestrictions} from './injury-journal.mjs';
import {compileInjuryCatalogProjection} from './injury-parts.mjs';
export {compileInjuryCatalogProjection};
import {reviewInjuryAdjustment,commitInjuryAdjustment} from './injury-adjustment.mjs';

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
