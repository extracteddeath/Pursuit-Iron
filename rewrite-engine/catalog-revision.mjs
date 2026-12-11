// Reviewed append-only catalog revision candidate. Do not activate this
// entry in the runtime catalog until all recipe, archive and queued-round
// consumers accept its exact versioned provenance.
export function floorGluteBridgeDefinition(){
    return {
        id:'bodyweight-floor-glute-bridge',name:'Bodyweight Floor Glute Bridge',
        equipment:['bodyweight'],movementFamily:'hip_extension',
        flags:{barbell:false,bodyweight:true,compound:false},
        muscles:{glutes:{role:'primary',credit:1},hamstrings:{role:'minor',credit:.25}},
        fatigue:{systemic:2,axial:0,lowerBack:0,grip:0,shoulder:0,elbow:0,knee:0},
        stability:4,loadability:1,technicalComplexity:3,setupCost:0,
        practicalReps:[8,30],preferredReps:{hypertrophy:[12,20]},
        suitability:{hypertrophy:6,strength:6},
        source:'isolated_floor_bridge_candidate',metadataConfidence:'moderate',
        legacyPart:'glutes',legacyPattern:'hip-extension',legacySubregion:null
    };
}
// The expected fingerprint is the original full catalog fingerprint,
// never a subset of exercised rows. Only a known exact suffix may be
// removed, and the complete retained array must match byte-for-byte
// canonical content. No arbitrary extra entries, edits, or reorderings.
export async function resolveExactCatalogRevision(catalog,expectedFingerprint,fingerprint,{verifiedCustomEntries=[]}={}){
    if(!Array.isArray(catalog)||!catalog.length||typeof fingerprint!=='function'||
        typeof expectedFingerprint!=='string'||! /^[a-f0-9]{64}$/.test(expectedFingerprint))return null;
    if(await fingerprint(catalog)===expectedFingerprint)return catalog;
    const addition=floorGluteBridgeDefinition();
    if(!Array.isArray(verifiedCustomEntries)||verifiedCustomEntries.some(e=>!e?.custom||typeof e.id!=='string'||!e.id.startsWith('custom:'))||
        new Set(verifiedCustomEntries.map(e=>e.id)).size!==verifiedCustomEntries.length)return null;
    const suffix=verifiedCustomEntries.length;
    const index=catalog.length-suffix-1;
    if(index<1||catalog.filter(e=>e?.id===addition.id).length!==1||
        catalog[index]?.id!==addition.id||await fingerprint(catalog[index])!==await fingerprint(addition)||
        suffix&&await fingerprint(catalog.slice(index+1))!==await fingerprint(verifiedCustomEntries))return null;
    const previous=[...catalog.slice(0,index),...catalog.slice(index+1)];
    return await fingerprint(previous)===expectedFingerprint?previous:null;
}

// Incumbent migration is a replay of an archived source, not a new
// program authoring operation. The reviewed new-only movement was never
// in that source catalog. Keep original full map/order and reject a
// conflicting definition instead of silently rewriting it.
export function legacyMigrationExerciseMap(current){
    const result=new Map(current),known=floorGluteBridgeDefinition();
    if(result.has(known.id)){
        const existing=result.get(known.id);
        if(JSON.stringify(existing)!==JSON.stringify(known))throw Error('LEGACY_CATALOG_REVISION_CONFLICT');
        result.delete(known.id);
    }
    return result;
}
