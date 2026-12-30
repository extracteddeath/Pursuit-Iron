import {unconfiguredWorkoutBinding,validUnconfiguredWorkoutBinding,isUnconfiguredWorkoutIdentity,unconfiguredDefaultGymId} from './manual-workout-context.mjs';
import {resolveLoadInventory,legacyStockCompatible,validDeferredInventory,confirmDeferredInventory,deferredStockCompatible} from './load-inventory.mjs';
import {fingerprint} from './plan-operations.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';

const key=s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/.test(s);
const label=s=>typeof s==='string'&&s.trim().length>0&&s.length<=80;
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const fail=(reason,detail=null)=>({status:'gym_registry_unresolved',reason,detail});
const array=(v,max,valid)=>Array.isArray(v)&&v.length<=max&&v.every(valid);
const unique=(v,f=x=>x)=>new Set(v.map(f)).size===v.length;
const fields=(v,names)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>names.includes(k));
const clone=v=>structuredClone(v);
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?
    '['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
const same=(a,b)=>stable(a)===stable(b);
const stockFields={exact:['kind','unit','loads'],grid:['kind','unit','minimum','maximum','increment'],
    barbell:['kind','unit','barWeight','platePairs'],smith:['kind','unit','barWeight','platePairs']};
function validStock(s){
    return fields(s,['id','label','inventory'])&&key(s.id)&&label(s.label)&&
        (validDeferredInventory(s.inventory)||Object.hasOwn(stockFields,s.inventory?.kind)&&fields(s.inventory,stockFields[s.inventory.kind])&&
        (!s.inventory.platePairs||s.inventory.platePairs.every(p=>fields(p,['weight','pairs'])))&&
        resolveLoadInventory(s.inventory).status==='inventory_ready');
}
// A bench angle is an optional, explicitly registered property of a new
// physical setup. It never changes the existing receipt identity schema.
// Missing means unrecorded, not flat, default, or inferred from a label.
export const validBenchAngle=value=>Number.isSafeInteger(value)&&value>=-30&&value<=90;
export function benchAngleLabel(value){
    if(!validBenchAngle(value))return 'Bench angle not recorded';
    return value===0?'Flat · 0°':value<0?'Decline · '+Math.abs(value)+'°':'Incline · '+value+'°';
}
// A recorded pulley position is an explicit setup attribute, not an
// inferred cable direction or a measured angle. Precise notch/height cues
// can remain notes; never retrofit this metadata onto a previous identity.
export const PULLEY_POSITIONS=Object.freeze(['low','middle','high']);
export const validPulleyPosition=value=>PULLEY_POSITIONS.includes(value);
export const pulleyPositionLabel=value=>validPulleyPosition(value)?({low:'Low pulley',middle:'Mid-height pulley',high:'High pulley'})[value]:'Pulley position not recorded';
export function registeredSetupMetadata(v){
    return {...(validBenchAngle(v?.benchAngleDegrees)?{benchAngleDegrees:v.benchAngleDegrees}:{}),
        ...(validPulleyPosition(v?.pulleyPosition)?{pulleyPosition:v.pulleyPosition}:{})};
}
// Exact IDs remain the authority. Only explicitly recognized conventional
// keys receive friendly copy; arbitrary user IDs are not normalized or merged.
const ATTACHMENT_LABELS=Object.freeze({none:'No attachment',default:'Default attachment (unspecified)',rope:'Rope',straight:'Straight bar',straight_bar:'Straight bar',ez_bar:'EZ bar',v_bar:'V-bar',d_handle:'D-handle',single_handle:'Single handle',ankle_strap:'Ankle cuff / strap',wrist_cuff:'Wrist cuff',dual_rope:'Double Rope',lat_bar:'Lat pulldown bar',neutral_grip:'Neutral-grip handle'});
export function attachmentDisplayLabel(id){
    if(typeof id!=='string'||!id)return 'Attachment not recorded';
    return Object.hasOwn(ATTACHMENT_LABELS,id)?ATTACHMENT_LABELS[id]:id;
}
export function equipmentSetupLabel(v){
    if(!v)return 'Equipment not recorded';
    const name=v.label??v.equipmentLabel??v.id??'Equipment not recorded';
    return [name,validBenchAngle(v.benchAngleDegrees)?benchAngleLabel(v.benchAngleDegrees):null,
        validPulleyPosition(v.pulleyPosition)?pulleyPositionLabel(v.pulleyPosition):null].filter(Boolean).join(' · ');
}
// Historical displays must distinguish conventional IDs with identical friendly
// names. This is presentation only; exact receipt and filter keys are untouched.
const setupGymName=(identity,labels)=>labels?.gymLabel??identity.gymId;
const setupEquipmentName=(identity,labels)=>equipmentSetupLabel(labels??{id:identity.equipmentInstanceId});
const setupGymKey=(identity,labels)=>JSON.stringify([identity.exerciseId,setupGymName(identity,labels)]);
const setupEquipmentKey=(identity,labels)=>JSON.stringify([identity.exerciseId,identity.gymId,setupEquipmentName(identity,labels)]);
// Build once per view; distinct physical IDs, not the number of rows or
// attachments, determine whether a friendly name needs disambiguation.
export function indexSetupScopeLabels(peers=[]){
    const gyms=new Map(),equipment=new Map();
    const add=(map,key,id)=>{const ids=map.get(key)??new Set();ids.add(id);map.set(key,ids);};
    for(const {identity,labels} of peers){
        add(gyms,setupGymKey(identity,labels),identity.gymId);
        add(equipment,setupEquipmentKey(identity,labels),identity.equipmentInstanceId);
    }
    return {gyms,equipment};
}
export function setupScopeDisplayLabel(identity,labels,peers=[]){
    const attachment=attachmentDisplayLabel(identity.attachmentId);
    const knownAlias=Object.keys(ATTACHMENT_LABELS).some(id=>id!==identity.attachmentId&&ATTACHMENT_LABELS[id]===attachment);
    const gym=setupGymName(identity,labels),equipment=setupEquipmentName(identity,labels);
    const index=Array.isArray(peers)?indexSetupScopeLabels(peers):peers;
    const collision=(ids,id)=>!!ids&&(ids.size>1||!ids.has(id));
    const gymCollision=collision(index.gyms.get(setupGymKey(identity,labels)),identity.gymId);
    const equipmentCollision=collision(index.equipment.get(setupEquipmentKey(identity,labels)),identity.equipmentInstanceId);
    return [gym+(gymCollision?' ('+identity.gymId+')':''),equipment+(equipmentCollision?' ('+identity.equipmentInstanceId+')':''),
        attachment+(knownAlias?' ('+identity.attachmentId+')':'')].join(' · ');
}
function validVariant(v,stockIds){
    return fields(v,['id','label','active','stockId','attachments','defaultAttachmentId','benchAngleDegrees','pulleyPosition'])&&key(v.id)&&
        (v.benchAngleDegrees===undefined||validBenchAngle(v.benchAngleDegrees))&&
        (v.pulleyPosition===undefined||validPulleyPosition(v.pulleyPosition))&&
        label(v.label)&&typeof v.active==='boolean'&&stockIds.has(v.stockId)&&
        array(v.attachments,100,key)&&v.attachments.length>0&&unique(v.attachments)&&
        v.attachments.includes(v.defaultAttachmentId);
}
function validMovement(m,stockIds){
    return fields(m,['exerciseId','variants','defaultId','legacyHistoryMachineId'])&&key(m.exerciseId)&&
        array(m.variants,100,v=>validVariant(v,stockIds))&&m.variants.length>0&&unique(m.variants,v=>v.id)&&
        (m.defaultId===null?!m.variants.some(v=>v.active):m.variants.some(v=>v.id===m.defaultId&&v.active))&&
        (m.legacyHistoryMachineId===undefined||m.legacyHistoryMachineId===null||
            m.variants.some(v=>v.id===m.legacyHistoryMachineId));
}
function validGym(g){
    if(!fields(g,['id','label','active','equipment','stocks','movements'])||!key(g.id)||!label(g.label)||
        typeof g.active!=='boolean'||!array(g.equipment,100,key)||!unique(g.equipment)||
        !array(g.stocks,500,validStock)||!unique(g.stocks,s=>s.id))return false;
    const ids=new Set(g.stocks.map(s=>s.id));
    return array(g.movements,1000,m=>validMovement(m,ids))&&unique(g.movements,m=>m.exerciseId);
}
export function validGymRegistry(registry){
    try{return fields(registry,['schemaVersion','revision','defaultGymId','gyms'])&&registry.schemaVersion===1&&
        int(registry.revision,1,Number.MAX_SAFE_INTEGER-1)&&array(registry.gyms,100,validGym)&&
        unique(registry.gyms,g=>g.id)&&
        (registry.defaultGymId===null?!registry.gyms.some(g=>g.active):registry.gyms.some(g=>g.id===registry.defaultGymId&&g.active));}
    catch{return false;}
}
// IDs remain in the registry after deactivation. Never reuse a previous
// physical machine ID for another movement or silently discard a scope.
export function retainsIdentities(before,after){
    return before.gyms.every(g=>{
        const next=after.gyms.find(x=>x.id===g.id);
        return next&&g.stocks.every(s=>next.stocks.some(x=>x.id===s.id))&&g.movements.every(m=>{
            const target=next.movements.find(x=>x.exerciseId===m.exerciseId);
            return target&&m.variants.every(v=>{
                const nv=target.variants.find(x=>x.id===v.id);
                return nv&&v.benchAngleDegrees===nv.benchAngleDegrees&&v.pulleyPosition===nv.pulleyPosition&&v.attachments.every(a=>nv.attachments.includes(a));
            });
        });
    });
}
const empty=()=>({schemaVersion:1,revision:0,defaultGymId:null,gyms:[]});
export function validGymWorkspace(workspace){
    if(!workspace)return false;
    const r=workspace.gymRegistry,j=workspace.gymRegistryJournal??[];
    if(!Array.isArray(j)||j.length>5000)return false;
    if(r===undefined)return j.length===0;
    if(!validGymRegistry(r)||j.length!==r.revision||!unique(j,x=>x?.operationId))return false;
    const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
    return j.every((x,i)=>fields(x,['operationId','registryRevision','requestFingerprint','approvalFingerprint','legacyArchiveFingerprint'])&&
        (x.legacyArchiveFingerprint===undefined||i===0&&digest(x.legacyArchiveFingerprint))&&
        key(x.operationId)&&x.registryRevision===i+1&&digest(x.requestFingerprint)&&digest(x.approvalFingerprint));
}
export function readGymRegistry(workspace){
    if(!validGymWorkspace(workspace))return fail('INVALID_SAVED_GYM_REGISTRY');
    const r=workspace?.gymRegistry;
    if(r===undefined)return {status:'gym_registry_ready',registry:empty(),workspaceRevision:workspace?.revision};
    return {status:'gym_registry_ready',registry:clone(r),workspaceRevision:workspace.revision};
}
// History labels are a display projection of the current validated registry.
 // Never use current defaults or other physical scopes for a historical row.
 // Retired identities are still valid references, not executable bindings.
export function historyEquipmentLabels(registry,identity){
    if(isUnconfiguredWorkoutIdentity(identity)){
        const scope=unconfiguredDefaultGymId(identity),gym=registry?.gyms?.find(g=>g.id===scope);
        return {gymLabel:gym?.label??(scope??'Unconfigured gym'),equipmentLabel:'Equipment not recorded',attachmentLabel:'Not recorded'};
    }
    if(!identity||!Array.isArray(registry?.gyms))return null;
    const gym=registry.gyms.find(g=>g.id===identity.gymId);
    const movement=gym?.movements.find(m=>m.exerciseId===identity.exerciseId);
    const variant=movement?.variants.find(v=>v.id===identity.equipmentInstanceId&&v.attachments.includes(identity.attachmentId));
    if(!gym||!variant)return null;
    return {gymLabel:gym.label,equipmentLabel:variant.label,gymActive:gym.active,equipmentActive:variant.active,
        ...registeredSetupMetadata(variant)};
}
// During a workout the gyms stay editable: the open workout keeps the weights
// it was made with, and what is asked of it next (an extra set, a swap) uses the
// gym as it is now. So only what the workout stands on has to stay: every lift
// in it keeps its gym, its machine and that machine's unit.
function openWorkoutKeepsItsGym(workout,before,after){
    if(!Array.isArray(workout?.rows)||!workout.rows.length)return false;
    const active=(r,id)=>r.gyms.some(g=>g.active&&g.id===id);
    const unit=(r,identity)=>{const b=resolveBinding(r,{...identity,manualInventory:undefined});
        return ['gym_binding_ready','gym_binding_deferred'].includes(b.status)?b.binding.inventory.unit??null:undefined;};
    return workout.rows.every(({identity})=>{
        if(isUnconfiguredWorkoutIdentity(identity)){
            const gym=unconfiguredDefaultGymId(identity);
            return gym===null||gym===undefined||!active(before,gym)||active(after,gym);
        }
        const was=unit(before,identity);
        return was===undefined||unit(after,identity)===was;
    });
}
// A custom lift made mid-workout may always be added to a gym, on a copy of an
// existing lift's setups there. Nothing already registered changes.
function customLiftSetupsOnly(registry,gyms,defaultGymId){
    if(!Array.isArray(gyms)||gyms.length!==registry.gyms.length||defaultGymId!==registry.defaultGymId)return false;
    let added=0;
    for(let i=0;i<gyms.length;i++){
        const was=registry.gyms[i],now=gyms[i];
        if(!now||!Array.isArray(now.movements)||now.id!==was.id)return false;
        const kept=now.movements.slice(0,was.movements.length),extra=now.movements.slice(was.movements.length);
        if(!same({...was},{...now,movements:was.movements})||!same(kept,was.movements))return false;
        for(const m of extra){
            if(typeof m?.exerciseId!=='string'||!m.exerciseId.startsWith('custom:')||was.movements.some(x=>x.exerciseId===m.exerciseId)||
                !was.movements.some(x=>same({...x,exerciseId:m.exerciseId},m)))return false;
            added++;
        }
    }
    return added>0;
}
export async function reviewGymRegistryUpdate(workspace,request){
    try{
        const old=readGymRegistry(workspace);
        if(old.status!=='gym_registry_ready')return old;
        if(!int(workspace?.revision,0,Number.MAX_SAFE_INTEGER-1)||!key(request?.operationId)||
            request.expectedWorkspaceRevision!==workspace.revision||request.expectedRegistryRevision!==old.registry.revision)
            return fail('INVALID_OR_STALE_GYM_REQUEST');
        const journal=workspace.gymRegistryJournal??[];
        if(!Array.isArray(journal)||journal.length>=5000||journal.some(x=>x.operationId===request.operationId))
            return fail('GYM_OPERATION_ID_UNAVAILABLE');
        const next={schemaVersion:1,revision:old.registry.revision+1,
            defaultGymId:request.defaultGymId,gyms:clone(request.gyms)};
        if(!validGymRegistry(next))return fail('INVALID_GYM_CONFIGURATION');
        if(!retainsIdentities(old.registry,next))return fail('HISTORICAL_EQUIPMENT_IDENTITY_REQUIRED');
        if(same({...old.registry,revision:next.revision},next))return fail('GYM_CONFIGURATION_UNCHANGED');
        if(workspace.activeWorkout&&!customLiftSetupsOnly(old.registry,next.gyms,next.defaultGymId)&&
            !openWorkoutKeepsItsGym(workspace.activeWorkout,old.registry,next))return fail('ACTIVE_WORKOUT_USES_THIS_EQUIPMENT');
        const proposal={policyVersion:'gym-registry-v1',operationId:request.operationId,
            workspaceRevision:workspace.revision,workspaceFingerprint:await fingerprint(workspace),
            registry:next,previousRegistryRevision:old.registry.revision,mayAutoApply:false};
        return {status:'gym_registry_review',proposal,approvalFingerprint:await fingerprint(proposal)};
    }catch{return fail('GYM_CONFIGURATION_REVIEW_FAILED');}
}
export async function applyGymRegistryUpdate(workspace,{request,review,approval}={}){
    try{
        if(!validGymWorkspace(workspace))return fail('INVALID_SAVED_GYM_REGISTRY');
        const old=workspace?.gymRegistryJournal??[],prior=old.find(x=>x.operationId===request?.operationId);
        if(prior)return prior.requestFingerprint===await fingerprint(request)&&approval?.accepted===true&&
            approval.fingerprint===prior.approvalFingerprint&&review?.approvalFingerprint===prior.approvalFingerprint&&
            await fingerprint(review.proposal)===prior.approvalFingerprint?
            {status:'gym_registry_already_applied',workspace,receipt:clone(prior)}:fail('GYM_OPERATION_ID_CONFLICT');
        const fresh=await reviewGymRegistryUpdate(workspace,request);
        if(fresh.status!=='gym_registry_review')return fresh;
        if(approval?.accepted!==true||approval.fingerprint!==fresh.approvalFingerprint||
            review?.approvalFingerprint!==fresh.approvalFingerprint||
            await fingerprint(review.proposal)!==fresh.approvalFingerprint)return fail('EXACT_GYM_APPROVAL_REQUIRED');
        const receipt={operationId:request.operationId,registryRevision:fresh.proposal.registry.revision,
            requestFingerprint:await fingerprint(request),approvalFingerprint:fresh.approvalFingerprint};
        return {status:'gym_registry_update_ready',receipt,workspace:{...clone(workspace),revision:workspace.revision+1,
            gymRegistry:fresh.proposal.registry,gymRegistryJournal:[...clone(old),receipt]}};
    }catch{return fail('GYM_CONFIGURATION_APPLICATION_FAILED');}
}
export async function commitGymRegistryUpdate(store,args){
    if(typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function')return fail('GYM_STORE_REQUIRED');
    try{
        args=clone(args);const w=await store.read(),r=await applyGymRegistryUpdate(w,args);
        if(r.status!=='gym_registry_update_ready')return r;
        if(await store.compareAndSwap({revision:w.revision,fingerprint:await fingerprint(w)},r.workspace))return r;
        const retry=await applyGymRegistryUpdate(await store.read(),args);
        return retry.status==='gym_registry_already_applied'?retry:fail('CONCURRENT_WORKSPACE_CHANGE');
    }catch{return fail('PERSISTENCE_RESULT_UNKNOWN');}
}
// New workout binding: the exact logical movement, gym, physical
// instance and attachment define comparable load history. No inferred
// machine equivalence, no hidden stock defaults, no relabeling units.
// Only the training adapter may offer an unconfigured logical scope.
// Missing movement at the implicit default gym may use a separate logical scope.
// Never downgrade an explicit selection, a registered movement or deferred stock.
export function reviewUnconfiguredWorkoutBinding(workspace,request){
    const saved=readGymRegistry(workspace);
    if(saved.status!=='gym_registry_ready')return saved;
    if(request?.gymId!==undefined||request?.equipmentInstanceId!==undefined||
        request?.attachmentId!==undefined||request?.manualInventory!==undefined)
        return fail('UNCONFIGURED_CONTEXT_NOT_AVAILABLE');
    const gym=saved.registry.gyms.find(g=>g.active&&g.id===saved.registry.defaultGymId);
    if(gym&&gym.movements.some(m=>m.exerciseId===request?.exerciseId))return fail('UNCONFIGURED_CONTEXT_NOT_AVAILABLE');
    const binding=unconfiguredWorkoutBinding({slotId:request?.slotId,exerciseId:request?.exerciseId,unit:request?.unit,
        ...(gym?{defaultGymId:gym.id}:{})});
    if(!binding||saved.registry.gyms.some(g=>g.id===binding.gymId))return fail('INVALID_UNCONFIGURED_WORKOUT_CONTEXT');
    return {status:'gym_binding_ready',registryRevision:saved.registry.revision,exerciseId:request.exerciseId,
        gymLabel:gym?.label??'Unconfigured gym',equipmentLabel:'Equipment not recorded',binding,manualContext:true,mayAutoApply:false};
}
// Explicit, workout-local percentage stock in a logical scope. Never
// register a gym or treat it as physically equivalent to a machine.
export function reviewLogicalPercentageStock(workspace,request){
    const scope=reviewUnconfiguredWorkoutBinding(workspace,{slotId:request?.slotId,exerciseId:request?.exerciseId,unit:request?.manualInventory?.unit??'lb'});
    if(scope.status!=='gym_binding_ready')return scope;
    const b=scope.binding;
    if(!['gymId','equipmentInstanceId','attachmentId'].every(k=>request?.[k]===b[k]))
        return fail('EXACT_LOGICAL_PERCENTAGE_SCOPE_REQUIRED');
    const saved=readGymRegistry(workspace),gym=saved.registry.gyms.find(g=>g.active&&g.id===saved.registry.defaultGymId);
    if(request.manualInventory===undefined)return {...scope,status:'gym_binding_deferred',logicalPercentageStock:true,reason:'CONFIRM_AVAILABLE_LOADS_FOR_THIS_WORKOUT'};
    const stock=confirmDeferredInventory({kind:'deferred',scope:'logical-percentage',unit:null,convention:'barbell_total'},
        request.manualInventory,'barbell_total',gym?.stocks.map(s=>s.inventory)??[]);
    if(stock.status!=='inventory_ready')return fail(stock.reason,request.slotId);
    return {...scope,manualContext:false,logicalPercentageStock:true,
        binding:{...b,inventory:stock.inventory,manualInventory:clone(stock.inventory),logicalPercentageStock:true}};
}
export function reviewGymBinding(workspace,request){
    if(isUnconfiguredWorkoutIdentity(request))return reviewLogicalPercentageStock(workspace,request);
    const saved=readGymRegistry(workspace);
    if(saved.status!=='gym_registry_ready')return saved;
    const reviewed=resolveBinding(saved.registry,request);
    if(reviewed.status!=='gym_binding_deferred')return reviewed;
    const previousStock=previousDeferredStock(workspace,saved.registry,request,reviewed.binding);
    return previousStock?{...reviewed,previousStock}:reviewed;
}
// A previous load is a suggestion, not a complete inventory. Only replayed
// actuals from the latest exact slot/machine/attachment visit are eligible.
// The athlete must review these values again; the registry remains deferred.
function previousDeferredStock(workspace,registry,request,binding){
    const history=workspace.finishedWorkouts??[];
    if(!Array.isArray(history)||history.some(w=>!w||!Number.isFinite(w.finishedAt)||!Array.isArray(w.rows)))return null;
    const scope=row=>row?.identity?.exerciseId===request.exerciseId&&
        ['slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>row.identity[k]===binding[k]);
    const visits=history.filter(w=>w.rows.some(r=>r.kind==='working'&&scope(r)))
        .sort((a,b)=>b.finishedAt-a.finishedAt);
    const last=visits[0];
    if(!last||visits[1]?.finishedAt===last.finishedAt||history.filter(w=>w.workoutId===last.workoutId).length!==1)return null;
    const replay=restoreWorkout(last);
    if(replay.status!=='session_ready'||replay.state.status!=='finished'||!same(replay.state,last))return null;
    const receipts=workoutReceipts(replay.state);
    const stored=(workspace.coachingReceipts??[]).filter(r=>r.workoutId===last.workoutId);
    if(receipts.status!=='receipts_ready'||stored.length!==receipts.receipts.length||
        receipts.receipts.some(r=>!stored.some(s=>same(s,r))))return null;
    const actuals=replay.state.rows.filter(r=>scope(r)&&r.status==='performed'&&['working','warmup'].includes(r.kind));
    const working=actuals.filter(r=>r.kind==='working');
    if(!working.length||new Set(actuals.map(r=>r.actual?.unit)).size!==1)return null;
    const unit=working[0].actual.unit,loads=[...new Set(actuals.map(r=>r.actual.load))].sort((a,b)=>a-b);
    const inventory={kind:'exact',unit,loads};
    const confirmation=resolveBinding(registry,{...request,...Object.fromEntries(
        ['gymId','equipmentInstanceId','attachmentId'].map(k=>[k,binding[k]])),manualInventory:inventory});
    if(confirmation.status!=='gym_binding_ready')return null;
    const workingLoads=[...new Set(working.map(r=>r.actual.load))];
    return {workoutId:last.workoutId,finishedAt:last.finishedAt,inventory:confirmation.binding.inventory,
        startingLoad:workingLoads.length===1?workingLoads[0]:null,requiresConfirmation:true};
}
function resolveBinding(registry,request){
    if(!key(request?.slotId)||!key(request.exerciseId))return fail('EXACT_MOVEMENT_BINDING_REQUIRED');
    const gym=registry.gyms.find(g=>g.id===(request.gymId??registry.defaultGymId)&&g.active);
    if(!gym)return fail('ACTIVE_GYM_REQUIRED');
    const movement=gym.movements.find(m=>m.exerciseId===request.exerciseId);
    if(!movement)return fail('GYM_MOVEMENT_NOT_CONFIGURED',request.exerciseId);
    const variant=movement.variants.find(v=>v.id===(request.equipmentInstanceId??movement.defaultId)&&v.active);
    if(!variant)return fail('ACTIVE_EQUIPMENT_INSTANCE_REQUIRED');
    const attachmentId=request.attachmentId??variant.defaultAttachmentId;
    if(!variant.attachments.includes(attachmentId))return fail('ATTACHMENT_NOT_CONFIGURED');
    const stock=gym.stocks.find(s=>s.id===variant.stockId);
    const deferred=validDeferredInventory(stock.inventory);
    const binding={slotId:request.slotId,gymId:gym.id,equipmentInstanceId:variant.id,attachmentId,
        inventory:clone(stock.inventory)};
    if(deferred){
        if(request.manualInventory===undefined)return {status:'gym_binding_deferred',registryRevision:registry.revision,
            exerciseId:movement.exerciseId,gymLabel:gym.label,equipmentLabel:variant.label,stockId:stock.id,binding,
            reason:'CONFIRM_AVAILABLE_LOADS_FOR_THIS_WORKOUT',mayAutoApply:false};
        const confirmed=confirmDeferredInventory(stock.inventory,request.manualInventory,request.loadingConvention??stock.inventory.convention??'external_load',
            gym.stocks.map(s=>s.inventory));
        if(confirmed.status!=='inventory_ready')return fail(confirmed.reason,request.slotId);
        binding.inventory=confirmed.inventory;
        binding.manualInventory=clone(confirmed.inventory);
    }else if(request.manualInventory!==undefined)return fail('VERIFIED_STOCK_CANNOT_BE_OVERRIDDEN',request.slotId);
    return {status:'gym_binding_ready',registryRevision:registry.revision,exerciseId:movement.exerciseId,
        gymLabel:gym.label,equipmentLabel:variant.label,stockId:stock.id,binding,
        // Legacy association is metadata for a separate migration review,
        // never authority to use unverified legacy receipts for progression.
        legacyHistoryMachineId:movement.legacyHistoryMachineId??null,mayAutoApply:false};
}
export function validateGymBindings(workspace,session,bindings){
    if(!validGymWorkspace(workspace))return fail('INVALID_SAVED_GYM_REGISTRY');
    const logical=bindings.filter(b=>b.logicalPercentageStock===true||b.inventory?.kind!=='manual_actual'&&isUnconfiguredWorkoutIdentity({...b,exerciseId:session.exercises.find(e=>e.slotId===b.slotId)?.exerciseId}));
    for(const b of logical){
        const ex=session.exercises.find(e=>e.slotId===b.slotId),p=ex?.prescription?.percentageProtocol;
        if(!p||!['rippler','jt','gzclp'].includes(p.scheme))return fail('LOGICAL_PERCENTAGE_STOCK_UNSUPPORTED',b.slotId);
        const reviewed=reviewLogicalPercentageStock(workspace,{...b,exerciseId:ex.exerciseId});
        if(reviewed.status!=='gym_binding_ready'||!same(reviewed.binding,Object.fromEntries(Object.keys(reviewed.binding).map(k=>[k,b[k]]))))
            return fail('EXACT_LOGICAL_PERCENTAGE_STOCK_REQUIRED',b.slotId);
    }
    const manual=bindings.filter(b=>b.inventory?.kind==='manual_actual');
    if(manual.length){
        for(const b of manual){
            const ex=session.exercises.find(e=>e.slotId===b.slotId);
            const r=reviewUnconfiguredWorkoutBinding(workspace,{slotId:b.slotId,exerciseId:ex?.exerciseId,unit:b.inventory.unit});
            if(!validUnconfiguredWorkoutBinding(ex?.exerciseId,b)||r.status!=='gym_binding_ready'||!same(r.binding,b))
                return fail('INVALID_UNCONFIGURED_WORKOUT_CONTEXT',b.slotId);
        }
        if(!workspace.gymRegistry?.gyms.some(g=>g.active)){
            if(workspace.gymRegistry!==undefined&&manual.length+logical.length!==bindings.length)return fail('EXACT_GYM_BINDING_REQUIRED');
            return {status:'gym_bindings_unconfigured'};
        }
    }
    if(workspace.gymRegistry===undefined)return {status:'gym_bindings_unconfigured'};
    for(const ex of session.exercises){
        const b=bindings.find(x=>x.slotId===ex.slotId);
        if(!b||!key(b.gymId)||!key(b.equipmentInstanceId)||!key(b.attachmentId))return fail('EXACT_GYM_BINDING_REQUIRED',ex.slotId);
        if(b.inventory?.kind==='manual_actual'||logical.includes(b))continue; // validated above against current default gym
        const r=resolveBinding(workspace.gymRegistry,{slotId:ex.slotId,exerciseId:ex.exerciseId,
            gymId:b.gymId,equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId,
            ...(b.manualInventory!==undefined?{manualInventory:b.manualInventory,
                loadingConvention:ex.prescription?.legacyLoadingConvention??(ex.prescription?.loadingMode==='bodyweight'?'bodyweight':undefined)}: {})});
        if(r.status!=='gym_binding_ready')return r.status==='gym_binding_deferred'?fail('MANUAL_STOCK_CONFIRMATION_REQUIRED',ex.slotId):r;
        if(!same(r.binding.inventory,b.inventory))return fail('GYM_STOCK_CHANGED_OR_UNREVIEWED',ex.slotId);
        // A migrated prescription retains its explicitly saved loading
        // basis. Do not allow a later gym edit or equipment switch to
        // silently reinterpret that prescription in different units of work.
        if(ex.prescription?.legacyLoadingConvention!==undefined&&
            !legacyStockCompatible({id:r.stockId,inventory:r.binding.inventory},[ex.prescription.legacyLoadingConvention]))
            return fail('LEGACY_LOAD_CONVENTION_STOCK_MISMATCH',ex.slotId);
    }
    return {status:manual.length?'gym_bindings_mixed':'gym_bindings_ready'};
}

// Local, read-only comparison of registered physical bindings for one
// saved planned week. This is not a workout issuance, a substitution, a
// forecast of recovery, or an approval to transfer load between setups.
export function reviewPlanGymCoverage(workspace,request={}){
    const refuse=reason=>({status:'plan_gym_coverage_unresolved',reason,mayAutoApply:false});
    if(!workspace||workspace.revision!==request.workspaceRevision||workspace.activeWorkout||
        !Array.isArray(workspace.plans)||!key(request.planId)||!key(request.weekId)||
        Object.keys(request).sort().join(',')!=='planId,planRevision,weekId,workspaceRevision')
        return refuse('PLAN_GYM_COVERAGE_STALE_OR_ACTIVE');
    const matches=workspace.plans.filter(p=>p.id===request.planId&&!p.libraryDisposition);
    const plan=matches.length===1?matches[0]:null;
    const weeks=plan?.weeks?.filter(w=>w.id===request.weekId);
    const week=weeks?.length===1?weeks[0]:null;
    if(!plan||plan.revision!==request.planRevision||week?.status!=='planned'||
        !Array.isArray(week.sessions)||!week.sessions.length||week.sessions.length>100||
        !unique(week.sessions,s=>s?.dayId)||week.sessions.some(s=>!key(s?.dayId)||
            !Array.isArray(s.exercises)||!s.exercises.length||s.exercises.length>100||
            !unique(s.exercises,e=>e?.slotId)||s.exercises.some(e=>!key(e?.slotId)||!key(e.exerciseId)||!int(e.sets,1,100))))
        return refuse('EXACT_PLANNED_GYM_COVERAGE_SCOPE_REQUIRED');
    const plannedSets=week.sessions.reduce((n,s)=>n+s.exercises.reduce((sum,e)=>sum+e.sets,0),0);
    if(week.audit?.status!=='pass'||week.audit.workingSets!==plannedSets)
        return refuse('PLAN_GYM_COVERAGE_DOSE_AUDIT_MISMATCH');
    const saved=readGymRegistry(workspace);
    if(saved.status!=='gym_registry_ready')return refuse(saved.reason);
    const gyms=saved.registry.gyms.filter(g=>g.active);
    const result=[];
    for(const gym of gyms){
        const days=[];
        for(const session of week.sessions){
            const rows=[];
            for(const ex of session.exercises){
                const convention=ex.prescription?.legacyLoadingConvention??(ex.prescription?.loadingMode==='bodyweight'?'bodyweight':null);
                const describe=binding=>{
                    let state='setup_required',reason=binding.reason??null,setup=null;
                    if(['gym_binding_ready','gym_binding_deferred'].includes(binding.status)){
                        const b=binding.binding,stock={id:binding.stockId,inventory:b.inventory};
                        const deferred=binding.status==='gym_binding_deferred';
                        const compatible=deferred?deferredStockCompatible(stock,convention?[convention]:[]):
                            !convention||legacyStockCompatible(stock,[convention]);
                        if(!compatible){state='stock_incompatible';reason='LOAD_CONVENTION_OR_STOCK_MISMATCH';}
                        else{
                            state=deferred?'confirm_loads':'registered';reason=deferred?binding.reason:null;
                            setup={gymId:b.gymId,equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId,
                                unit:b.inventory.unit,requiresLoadConfirmation:deferred};
                        }
                    }
                    return {state,reason,setup};
                };
                const request={slotId:ex.slotId,exerciseId:ex.exerciseId,gymId:gym.id};
                const primary=describe(resolveBinding(saved.registry,request));
                const movement=gym.movements.find(m=>m.exerciseId===ex.exerciseId);
                // Show compatible non-default machines for the same slot.
                // They are choices only, not additional covered sets, and
                // cannot supply load/percentage approval or change default.
                const alternateSetups=(movement?.variants??[]).filter(v=>v.active&&v.id!==movement.defaultId)
                    .map(v=>({equipmentLabel:v.label,...registeredSetupMetadata(v),...describe(resolveBinding(saved.registry,
                        {...request,equipmentInstanceId:v.id}))}))
                    .filter(x=>x.setup!==null);
                // Attachments are separate reviewed physical identities even on the
                // same machine. Never count these choices as additional dose.
                const alternateAttachments=(movement?.variants??[]).filter(v=>v.active)
                    .flatMap(v=>v.attachments.filter(id=>id!==v.defaultAttachmentId)
                        .map(attachmentId=>({equipmentLabel:v.label,...describe(resolveBinding(saved.registry,
                            {...request,equipmentInstanceId:v.id,attachmentId}))})))
                    .filter(x=>x.setup!==null);
                rows.push({slotId:ex.slotId,exerciseId:ex.exerciseId,workingSets:ex.sets,...primary,alternateSetups,alternateAttachments});
            }
            const dose={registered:0,confirm_loads:0,setup_required:0,stock_incompatible:0};
            for(const row of rows)dose[row.state]+=row.workingSets;
            days.push({dayId:session.dayId,workingSets:rows.reduce((n,r)=>n+r.workingSets,0),dose,rows});
        }
        const dose={registered:0,confirm_loads:0,setup_required:0,stock_incompatible:0};
        for(const day of days)for(const k of Object.keys(dose))dose[k]+=day.dose[k];
        result.push({gymId:gym.id,gymLabel:gym.label,isDefault:gym.id===saved.registry.defaultGymId,
            workingSets:days.reduce((n,d)=>n+d.workingSets,0),dose,days});
    }
    return {status:'plan_gym_coverage_ready',policyVersion:'plan-gym-coverage-v1',
        workspaceRevision:workspace.revision,registryRevision:saved.registry.revision,planId:plan.id,planRevision:plan.revision,
        weekId:week.id,scope:'registered_default_bindings_only',gyms:result,
        noRegisteredGym:gyms.length===0,requiresWorkoutReview:true,loadTransfer:'REVIEW_SEPARATELY',mayAutoApply:false};
}
