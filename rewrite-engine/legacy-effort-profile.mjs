// Independent representation of the incumbent progressive_rir_v1
// effort policy. The profile is not a strength scheme or automatic load
// progression authority. Its exact positional bands can be explicitly
// reviewed without changing the original saved ownership.
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const band=v=>Array.isArray(v)&&v.length===2&&int(v[0],0,10)&&int(v[1],v[0],10);
export function compileLegacyEffortProfile({profile,range,sets,role}={}){
    if(profile!=='progressive_rir_v1'||!band(range)||!int(sets,1,20)||
        !['hypertrophy_compound','hypertrophy_isolation'].includes(role))return null;
    const [lo,hi]=range;
    return {profile,range:[...range],ranges:Array.from({length:sets},(_,i)=>sets<2?[...range]:
        i===sets-1?[Math.max(lo,Math.min(1,hi)),hi]:[Math.min(hi,Math.max(1,lo)+1),hi])};
}
export function reviewLegacyEffortRow(row,mode,{pairMigrationMode}={}){
    if(!row.effortProfile)return {status:'legacy_effort_ready',profile:null};
    if(mode!=='reviewed_profile'||row.ownership?.rir==='user'||(row.supersetGroup&&pairMigrationMode!=='reviewed_sequential')||row.technique||
        !['double','dynamic','linear','ladder'].includes(row.progressionStyle))
        return {status:'legacy_effort_unresolved',reason:'LEGACY_EFFORT_CONTEXT_REVIEW_REQUIRED'};
    const profile=compileLegacyEffortProfile({profile:row.effortProfile,range:row.rirRange,sets:row.sets,role:row.role});
    return profile?{status:'legacy_effort_ready',profile}:{status:'legacy_effort_unresolved',reason:'LEGACY_EFFORT_PROFILE_UNSUPPORTED'};
}
