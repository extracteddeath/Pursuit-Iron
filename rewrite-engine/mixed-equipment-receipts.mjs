// A mixed physical-equipment exposure retains the original programmed
// positions. A position worked on another machine is NOT an actual skip;
// it is a typed absence in this particular machine's evidence stream.
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const key=s=>typeof s==='string'&&s.length>0;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
export const equipmentScope=i=>JSON.stringify(fields.map(k=>i[k]));
export const scopedEquipmentReceiptId=(workoutId,identity)=>JSON.stringify([workoutId,identity.slotId,'equipment-v1',
    identity.gymId,identity.equipmentInstanceId,identity.attachmentId]);
export const outsideEquipmentPosition=s=>s?.status==='skipped'&&s.omissionReason==='OTHER_EQUIPMENT';
export function partitionEquipmentRows(rows){
    if(!Array.isArray(rows)||!rows.length||rows.length>20||
        rows.some(r=>r.kind!=='working'||!fields.every(k=>key(r.identity?.[k]))||
            !int(r.position,1,rows.length)||!['performed','skipped'].includes(r.status))||
        new Set(rows.map(r=>r.position)).size!==rows.length)
        return {status:'mixed_equipment_unresolved',reason:'INVALID_WORKING_POSITIONS'};
    const first=rows[0],groups=new Map();
    if(rows.some(r=>r.identity.slotId!==first.identity.slotId||r.identity.exerciseId!==first.identity.exerciseId||
        r.identity.gymId!==first.identity.gymId||r.issuedTarget?.unit!==first.issuedTarget?.unit))
        return {status:'mixed_equipment_unresolved',reason:'MIXED_LOGICAL_MOVEMENT_OR_UNIT'};
    for(const row of rows){
        const id=equipmentScope(row.identity);
        if(!groups.has(id))groups.set(id,{identity:structuredClone(row.identity),positions:[]});
        groups.get(id).positions.push(row.position);
    }
    return {status:'equipment_partitions_ready',mixed:groups.size>1,partitions:[...groups.values()]};
}
// Public receipt consumers must validate the entire slot partition, not
// merely accept duplicate slot IDs on the strength of a boolean flag.
export function validEquipmentReceiptPartition(receipts){
    if(!Array.isArray(receipts)||receipts.length<2||receipts.length>20)return false;
    const first=receipts[0],n=first.plannedWorkingSets;
    if(!int(n,1,20)||!Array.isArray(first.sets)||!first.identity)return false;
    const scopes=new Set(),owned=new Set();
    for(const r of receipts){
        if(!r||r.mixedEquipment!==true||r.workoutId!==first.workoutId||r.planId!==first.planId||
            r.weekId!==first.weekId||r.dayId!==first.dayId||r.planRevision!==first.planRevision||
            r.sessionRevision!==first.sessionRevision||r.completedAt!==first.completedAt||r.unit!==first.unit||
            r.identity?.slotId!==first.identity.slotId||r.identity?.exerciseId!==first.identity.exerciseId||
            r.identity?.gymId!==first.identity.gymId||!fields.every(k=>key(r.identity?.[k]))||
            r.receiptId!==scopedEquipmentReceiptId(r.workoutId,r.identity)||
            r.plannedWorkingSets!==n||!same(r.progressionContext,first.progressionContext)||
            !Array.isArray(r.sets)||r.sets.length!==n||new Set(r.sets.map(s=>s.position)).size!==n||
            r.sets.some(s=>!int(s.position,1,n)||!['performed','skipped'].includes(s.status))||
            scopes.has(equipmentScope(r.identity)))return false;
        scopes.add(equipmentScope(r.identity));
        let count=0;
        for(const s of r.sets){
            if(s.omissionReason==='OTHER_EQUIPMENT'){
                if(!outsideEquipmentPosition(s)||Object.keys(s).some(k=>!['position','status','omissionReason'].includes(k)))return false;
                continue;
            }
            if(owned.has(s.position))return false;
            owned.add(s.position);count++;
        }
        if(!count)return false;
    }
    return owned.size===n;
}
