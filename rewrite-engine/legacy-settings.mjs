import {fingerprint} from './plan-operations.mjs';
import {resolveLoadInventory} from './load-inventory.mjs';

const key=s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/.test(s);
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const clone=x=>structuredClone(x);
const fail=(reason,detail=null)=>({status:'legacy_settings_unresolved',reason,detail});
const raw=storage=>({store:storage.getItem('wpb:v1'),live:storage.getItem('wpb:live')});
const units=['lb','kg'];
// Read saved settings exactly, before incumbent normalization can supply
// defaults or discard invalid values. No writes to either legacy key.
export async function captureLegacySettings(storage){
    try{
        if(typeof storage?.getItem!=='function')return fail('LEGACY_STORAGE_REQUIRED');
        const snapshot=raw(storage);
        if(typeof snapshot.store!=='string')return fail('LEGACY_APP_STORE_REQUIRED');
        if(snapshot.live!==null&&JSON.parse(snapshot.live)!==null)
            return fail('LEGACY_ACTIVE_WORKOUT_REQUIRES_RESOLUTION');
        const data=JSON.parse(snapshot.store);
        if(!object(data)||!Array.isArray(data.gyms??[])||!Array.isArray(data.injuryLog??[]))
            return fail('INVALID_LEGACY_SETTINGS');
        const gyms=data.gyms??[];
        if(gyms.length>100||gyms.some(g=>!object(g)||!key(g.id))||
            new Set(gyms.map(g=>g.id)).size!==gyms.length||
            data.activeGymId!=null&&!gyms.some(g=>g.id===data.activeGymId))
            return fail('AMBIGUOUS_LEGACY_GYM_IDENTITIES');
        const packet={schemaVersion:1,sourceFingerprint:await fingerprint(snapshot),
            gyms:clone(gyms),activeGymId:data.activeGymId??null,
            injuryLog:clone(data.injuryLog??[]),unit:data.unit??null,
            globalPlates:clone(data.plates??null),mayWrite:false};
        const approvalFingerprint=await fingerprint(packet),after=raw(storage);
        if(after.store!==snapshot.store||after.live!==snapshot.live)return fail('LEGACY_SETTINGS_SOURCE_CHANGED');
        return {status:'legacy_settings_captured',packet,approvalFingerprint};
    }catch{return fail('LEGACY_SETTINGS_SOURCE_UNREADABLE');}
}
export async function verifyLegacySettings(storage,capture){
    try{
        if(capture?.status!=='legacy_settings_captured'||
            await fingerprint(capture.packet)!==capture.approvalFingerprint)
            return fail('LEGACY_SETTINGS_CAPTURE_TAMPERED');
        const current=await captureLegacySettings(storage);
        if(current.status!=='legacy_settings_captured')return current;
        if(current.approvalFingerprint!==capture.approvalFingerprint)
            return fail('LEGACY_SETTINGS_SOURCE_STALE');
        return {status:'legacy_settings_verified',packet:clone(current.packet)};
    }catch{return fail('LEGACY_SETTINGS_CAPTURE_TAMPERED');}
}
const stock=(id,label,inventory)=>({id,label,inventory});
const exactStock=(id,values,unit)=>{
    if(!units.includes(unit)||!Array.isArray(values)||!values.length||
        values.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<0))return null;
    const s=stock('rack:'+id,id,{kind:'exact',unit,loads:[...new Set(values)].sort((a,b)=>a-b)});
    return resolveLoadInventory(s.inventory).status==='inventory_ready'?s:null;
};
// Convert only explicitly stored rack lists and same-unit plate stock.
// Missing maxima, assumed defaults, or unit rounding require user review.
// Never mistake a maximum load for an exact increment inventory.
export async function reviewLegacyGymStock(capture){
    try{
        if(capture?.status!=='legacy_settings_captured'||await fingerprint(capture.packet)!==capture.approvalFingerprint)
            return fail('LEGACY_SETTINGS_CAPTURE_TAMPERED');
        const gyms=[];
        for(const g of capture.packet.gyms){
            const issues=[],stocks=[],machineVariants=[];
            if(!Array.isArray(g.equipment)||g.equipment.some(x=>!key(x)))return fail('INVALID_LEGACY_EQUIPMENT',g.id);
            if(g.inventory!==undefined&&!object(g.inventory)||g.limits!==undefined&&!object(g.limits)||
                g.barWeights!==undefined&&!object(g.barWeights)||g.platePairs!==undefined&&!object(g.platePairs)||
                g.machineVariants!==undefined&&!object(g.machineVariants))return fail('INVALID_LEGACY_GYM_FIELDS',g.id);
            for(const [id,values] of Object.entries(g.inventory??{})){
                const s=key(id)?exactStock(id,values,g.limitUnit):null;
                if(s)stocks.push(s);
                else issues.push({kind:'rack',id,reason:'EXACT_RACK_OR_UNIT_REVIEW_REQUIRED'});
            }
            for(const [id,value] of Object.entries(g.limits??{}))
                issues.push({kind:'limit',id,value,unit:g.limitUnit??null,reason:'LIMIT_REQUIRES_EXACT_STOCK_REVIEW'});
            for(const kind of ['barbell','smith']){
                if(!g.equipment.includes(kind)&&g.barWeights?.[kind]===undefined)continue;
                const unit=g.barWeights?.unit,mass=g.barWeights?.[kind],pairs=g.platePairs?.[unit];
                if(!units.includes(unit)||typeof mass!=='number'||!object(pairs)||
                    Object.entries(pairs).some(([weight,count])=>!/^\d+(\.\d+)?$/.test(weight)||
                        !Number.isSafeInteger(count)||count<0)){
                    issues.push({kind:'bar',id:kind,reason:'EXPLICIT_SAME_UNIT_BAR_AND_PLATE_STOCK_REQUIRED'});continue;
                }
                const inventory={kind,unit,barWeight:mass,
                    platePairs:Object.entries(pairs).map(([weight,pairs])=>({weight:Number(weight),pairs}))
                        .sort((a,b)=>a.weight-b.weight)};
                if(resolveLoadInventory(inventory).status!=='inventory_ready')
                    issues.push({kind:'bar',id:kind,reason:'BAR_STOCK_PRECISION_OR_RANGE_REVIEW_REQUIRED'});
                else stocks.push(stock('bar:'+kind,kind,inventory));
            }
            for(const [exerciseId,m] of Object.entries(g.machineVariants??{})){
                if(!key(exerciseId)||!object(m)||!Array.isArray(m.instances)||m.instances.length>100||
                    m.instances.some(v=>!object(v)||!key(v.id)||typeof v.label!=='string'||!v.label.trim())||
                    new Set(m.instances.map(v=>v.id)).size!==m.instances.length||
                    m.defaultId!=null&&!m.instances.some(v=>v.id===m.defaultId&&v.active!==false)||
                    m.legacyHistoryMachineId!=null&&!m.instances.some(v=>v.id===m.legacyHistoryMachineId))
                    return fail('AMBIGUOUS_LEGACY_MACHINE_IDENTITIES',{gymId:g.id,exerciseId});
                machineVariants.push({exerciseId,defaultId:m.defaultId??null,
                    legacyHistoryMachineId:m.legacyHistoryMachineId??null,instances:clone(m.instances),
                    reason:'CANONICAL_MOVEMENT_ATTACHMENT_AND_STOCK_BINDING_REQUIRED'});
            }
            gyms.push({gymId:g.id,label:g.name??null,equipment:clone(g.equipment),stocks,
                machineVariants,issues,source:clone(g)});
        }
        return {status:'legacy_gym_stock_review',sourceFingerprint:capture.packet.sourceFingerprint,
            defaultGymId:capture.packet.activeGymId,gyms,mayAutoApply:false,
            requiresCanonicalMovementBindings:true};
    }catch{return fail('LEGACY_GYM_STOCK_REVIEW_FAILED');}
}
