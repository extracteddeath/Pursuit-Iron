// A logical logging scope is not a registered gym, machine or load grid.
// Never interpret this context as physical equivalence or available stock.
// The unit is the visible app preference / session choice.
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
export const UNCONFIGURED_GYM_ID='unconfigured-training-v1';
export const UNCONFIGURED_ATTACHMENT_ID='not-recorded';
const prefix=UNCONFIGURED_GYM_ID+':';
// Scoped logical gym IDs distinguish unrecorded movements at different default gyms.
export function unconfiguredDefaultGymId(identity){
    return typeof identity?.gymId==='string'&&identity.gymId.startsWith(prefix)&&key(identity.gymId.slice(prefix.length))?identity.gymId.slice(prefix.length):null;
}
export function unconfiguredWorkoutBinding({slotId,exerciseId,unit='lb',defaultGymId}={}){
    if(!key(slotId)||!key(exerciseId)||exerciseId.length>130||!['lb','kg'].includes(unit))return null;
    const gymId=defaultGymId===undefined?UNCONFIGURED_GYM_ID:key(defaultGymId)?prefix+defaultGymId:null;
    if(!key(gymId))return null;
    return {slotId,gymId,equipmentInstanceId:'unconfigured:'+exerciseId,
        attachmentId:UNCONFIGURED_ATTACHMENT_ID,inventory:{kind:'manual_actual',unit}};
}
export function validUnconfiguredInventory(inventory){
    return !!inventory&&Object.keys(inventory).sort().join(',')==='kind,unit'&&
        inventory.kind==='manual_actual'&&['lb','kg'].includes(inventory.unit);
}
export function isUnconfiguredWorkoutIdentity(identity){
    return !!identity&&key(identity.exerciseId)&&(identity.gymId===UNCONFIGURED_GYM_ID||unconfiguredDefaultGymId(identity)!==null)&&
        identity.equipmentInstanceId==='unconfigured:'+identity.exerciseId&&identity.attachmentId===UNCONFIGURED_ATTACHMENT_ID;
}
export function validUnconfiguredWorkoutBinding(exerciseId,binding){
    if(!validUnconfiguredInventory(binding?.inventory))return false;
    const scope=unconfiguredDefaultGymId(binding);
    const canonical=unconfiguredWorkoutBinding({slotId:binding.slotId,exerciseId,unit:binding.inventory.unit,...(scope!==null?{defaultGymId:scope}:{})});
    return !!canonical&&Object.keys(binding).sort().join(',')===Object.keys(canonical).sort().join(',')&&
        Object.keys(canonical).every(k=>k==='inventory'?validUnconfiguredInventory(binding.inventory)&&canonical.inventory.unit===binding.inventory.unit:canonical[k]===binding[k]);
}

// Workout-local confirmed stock for ordinary logical replacements. Never
// register it or interpret it as a physical-machine inventory.
export function validLogicalReplacementStock(stock,unit){
    return !!stock&&Object.keys(stock).sort().join(',')==='kind,loads,unit'&&
        stock.kind==='exact'&&stock.unit===unit&&['lb','kg'].includes(unit)&&
        Array.isArray(stock.loads)&&stock.loads.length>=1&&stock.loads.length<=100&&
        stock.loads.every((n,i)=>Number.isFinite(n)&&n>0&&n<=100000&&
            Math.abs(n*100-Math.round(n*100))<1e-6&&(i===0||n>stock.loads[i-1]));
}
