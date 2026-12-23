import {fingerprint} from './plan-operations.mjs';
import {resolveLoadInventory,legacyStockCompatible,validDeferredInventory,deferredStockCompatible} from './load-inventory.mjs';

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
                g.barWeights!=null&&!object(g.barWeights)||g.platePairs!==undefined&&!object(g.platePairs)||
                g.machineVariants!==undefined&&!object(g.machineVariants))return fail('INVALID_LEGACY_GYM_FIELDS',g.id);
            // The original app saves limitUnit only when load limits are edited;
            // editing a rack list never sets it, and every reader of the rack
            // (its editor label, prescriptions, analytics) then takes it as kg.
            // Read a missing unit the same way. An explicit unit it doesn't
            // know still requires review.
            const rackUnit=g.limitUnit===undefined||g.limitUnit===null||g.limitUnit===''?'kg':g.limitUnit;
            for(const [id,values] of Object.entries(g.inventory??{})){
                const s=key(id)?exactStock(id,values,rackUnit):null;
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
                    // An incomplete bar record may still contain exact plate counts.
                    // Expose only saved evidence, never synthesize an effective mass.
                    const partialBar=mass===undefined&&units.includes(unit)&&object(pairs)&&
                        Object.keys(pairs).length>0&&Object.entries(pairs).every(([weight,count])=>
                            /^\d+(\.\d+)?$/.test(weight)&&Number.isFinite(Number(weight))&&Number(weight)>0&&
                            Number.isSafeInteger(count)&&count>=0)?
                        {unit,platePairs:Object.entries(pairs).map(([weight,pairs])=>({weight:Number(weight),pairs})).sort((a,b)=>a.weight-b.weight)}:null;
                    issues.push({kind:'bar',id:kind,reason:'EXPLICIT_SAME_UNIT_BAR_AND_PLATE_STOCK_REQUIRED',
                        ...(partialBar?{partialBar}:{}),...(units.includes(unit)?{savedUnit:unit}:{}),
                        ...(units.includes(unit)&&Number.isFinite(mass)&&mass>=0?{savedMass:mass}:{})});continue;
                }
                const inventory={kind,unit,barWeight:mass,
                    platePairs:Object.entries(pairs).map(([weight,pairs])=>({weight:Number(weight),pairs}))
                        .sort((a,b)=>a.weight-b.weight)};
                if(resolveLoadInventory(inventory).status!=='inventory_ready')
                    issues.push({kind:'bar',id:kind,reason:'BAR_STOCK_PRECISION_OR_RANGE_REVIEW_REQUIRED',
                        ...(units.includes(unit)?{savedUnit:unit}:{}),
                        ...(units.includes(unit)&&Number.isFinite(mass)&&mass>=0?{savedMass:mass}:{})});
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


// Deterministic read-only prefill. The incumbent has no physical attachment
// identity; retain that unspecified scope, not an invented rope or handle.
const legacyAttachment='legacy-unspecified';
export function prepareAutomaticGymDraft(source,movementChoices,requiredMovements,canonicalId,sourceUnit,isDefault=true){
    const gym={id:source.gymId,label:source.label,equipment:clone(source.equipment),stocks:clone(source.stocks),
        machineChoices:{},resolutions:{},bindings:{}};
    const matches=source.machineVariants.map(m=>({legacy:m,exerciseId:canonicalId(m.exerciseId)}));
    const scopesFor=exerciseId=>(source.historyScopes??[]).filter(s=>canonicalId(s.legacyExerciseId)===exerciseId);
    const knownAttachment=(exerciseId,instanceId)=>{
        const exact=[...new Set(scopesFor(exerciseId).filter(s=>s.instanceId===instanceId).map(s=>s.attachmentId))];
        return exact.length===1?exact[0]:legacyAttachment;
    };
    const mapped=new Set();
    const addStock=s=>{
        if(!validDeferredInventory(s.inventory)&&resolveLoadInventory(s.inventory).status!=='inventory_ready'||gym.stocks.some(x=>x.id===s.id))return null;
        gym.stocks.push(s);return s;
    };
    const namedStock=(ids,conventions)=>gym.stocks.find(s=>ids.includes(s.id)&&
        (!conventions?.length||legacyStockCompatible(s,conventions)));
    const defer=(id,label,scope,unit,extra={})=>addStock({id,label,inventory:{kind:'deferred',scope,unit:units.includes(unit)?unit:null,...extra}});
    for(const [mi,{legacy:m,exerciseId}] of matches.entries()){
        if(!exerciseId||!movementChoices.some(x=>x.id===exerciseId)||matches.filter(x=>x.exerciseId===exerciseId).length!==1)continue;
        mapped.add(exerciseId);
        const c={exerciseId,variants:{}};
        gym.machineChoices[m.exerciseId]=c;
        const conventions=requiredMovements.find(x=>x.id===exerciseId)?.loadingConventions;
        for(const [vi,v] of m.instances.entries()){
            const l=v.loading??{},inventory={kind:'grid',unit:l.unit,minimum:l.minimum,maximum:l.maximum,increment:l.increment};
            // Complete per-instance overrides identify this stock; partial
            // overrides and gym-wide maxima do not prove a physical stack.
            const gridId='machine:'+m.exerciseId+':'+v.id;
            let stock=gridId.length<=160?addStock({id:gridId,label:v.label,inventory}):null;
            if(!stock)stock=namedStock(['rack:'+v.id,...(m.instances.length===1?['rack:'+m.exerciseId]:[]),
                ...(conventions?.length===1&&['machine_stack','cable_stack'].includes(conventions[0])?['rack:machine']:[])],v.active===false?undefined:conventions);
            if(stock&&((l.unit!==undefined&&stock.inventory.unit!==l.unit)||
                ['minimum','maximum','increment'].some(k=>l[k]!==undefined&&stock.inventory[k]!==l[k])))stock=null;
            if(stock&&v.active!==false&&conventions?.length&&!legacyStockCompatible(stock,conventions))stock=null;
            if(!stock)stock=defer('deferred:machine:'+mi+':'+vi,v.label,'machine',l.unit,{
                ...Object.fromEntries(['minimum','maximum','increment'].filter(k=>l[k]!==undefined).map(k=>[k,l[k]])),
                ...(conventions?.length===1?{convention:conventions[0]}:{})});
            c.variants[v.id]={attachment:knownAttachment(exerciseId,v.id),...(stock?{stockId:stock.id}:{})};
        }
    }
    for(const issue of source.issues){
        if(issue.kind==='bar'){
            const s=defer('deferred:bar:'+issue.id,issue.id+' · configure later','bar:'+issue.id,issue.savedUnit,
                {convention:issue.id==='smith'?'smith_total':'barbell_total',...(issue.savedMass!==undefined?{minimum:issue.savedMass}:{})});
            if(s)gym.resolutions[JSON.stringify([issue.kind,issue.id])]={stockId:s.id,note:'Preserved original bar and plate evidence; exact stock deferred.'};
            continue;
        }
        if(issue.kind!=='limit'||!['lb','kg'].includes(issue.unit)||!Number.isFinite(issue.value)||issue.value<0)continue;
        const s=gym.stocks.find(s=>s.id==='rack:'+issue.id||s.id==='bar:'+issue.id);
        const resolved=resolveLoadInventory(s?.inventory);
        if(resolved.status==='inventory_ready'&&resolved.unit===issue.unit&&resolved.loads.at(-1)<=issue.value*100)
            gym.resolutions[JSON.stringify([issue.kind,issue.id])]={stockId:s.id,note:'Preserved saved inventory and compatible saved load ceiling.'};
        else if(!s){
            const pending=defer('deferred:limit:'+issue.id,issue.id+' · saved ceiling','limit:'+issue.id,issue.unit,{maximum:issue.value});
            if(pending)gym.resolutions[JSON.stringify([issue.kind,issue.id])]={stockId:pending.id,note:'Saved load ceiling preserved; exact stock deferred.'};
        }
    }
    for(const [index,m] of requiredMovements.entries()){
        if(mapped.has(m.id)||!isDefault)continue;
        if(m.loadingConventions?.length>1)continue;
        const mode=m.loadingConventions[0];
        let s=null;
        if(mode==='barbell_total')s=namedStock(['bar:barbell'],[mode]);
        if(mode==='smith_total')s=namedStock(['bar:smith'],[mode]);
        if(mode==='dumbbell_per_hand')s=namedStock(['rack:dumbbell'],[mode]);
        if(['machine_stack','cable_stack'].includes(mode))s=namedStock(['rack:machine'],[mode]);
        if(mode==='bodyweight'&&['lb','kg'].includes(sourceUnit)){
            s=namedStock(['legacy:bodyweight'],[mode])??addStock({id:'legacy:bodyweight',label:'Bodyweight',inventory:{kind:'exact',unit:sourceUnit,loads:[0]}});
        }
        if(!s){
            const bar=({barbell_total:'barbell',smith_total:'smith'})[mode];
            s=bar?gym.stocks.find(s=>s.id==='deferred:bar:'+bar):null;
            if(!s)s=defer('deferred:movement:'+index,m.name??m.id,'movement',null,mode?{convention:mode}:{});
        }
        if(s){
            const exact=scopesFor(m.id).filter(x=>!mode||x.loadingConvention===mode);
            const instances=[...new Set(exact.map(x=>x.instanceId))];
            const variantId=instances.length===1?instances[0]:'reviewed';
            gym.bindings[m.id]={stockId:s.id,name:s.label,variantId,attachment:knownAttachment(m.id,variantId)};
        }
    }
    return gym;
}

// Read-only settings decision inventory bound to the reviewed calendar
// and source epoch. Do not turn the current display unit into a historical
// measurement unit or supply invented load inventory defaults.
export async function reviewInitialTransferSettings(storage,{ownership,baseCatalog,inventoryFingerprint,choices,
    programmingFingerprint,continuityFingerprint,today,sourceCalendars}={}){
    try{
        const owned=()=>typeof ownership?.writable==='function'&&ownership.writable()&&
            storage.getItem('wpb:engine-authority-v1')===null;
        if(!owned())return fail('LEGACY_SOURCE_OWNERSHIP_REQUIRED');
        ownership.require();
        const original=raw(storage);
        const {reviewInitialTransferContinuity}=await import('./legacy-library-stage.mjs');
        const continuity=await reviewInitialTransferContinuity(storage,{ownership,baseCatalog,inventoryFingerprint,
            choices,programmingFingerprint,today,sourceCalendars});
        if(continuity.status!=='initial_transfer_continuity_review'||continuity.reviewFingerprint!==continuityFingerprint)
            return fail(continuity.reason??'TRANSFER_CONTINUITY_REVIEW_STALE');
        const {prepareInitialTransferProgramming}=await import('./legacy-app-source.mjs');
        const prepared=await prepareInitialTransferProgramming(storage,{ownership,baseCatalog,inventoryFingerprint,choices});
        if(prepared.status!=='initial_transfer_prepared'||prepared.batch.reviewFingerprint!==programmingFingerprint)
            return fail('TRANSFER_PROGRAMMING_REVIEW_STALE');
        const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
        const required=new Map();
        for(const r of prepared.batch.packet.results.filter(r=>r.status==='suffix_reviewed'))
            for(const w of r.candidate.plan.weeks)for(const s of w.sessions)for(const e of s.exercises){
                if(!required.has(e.exerciseId))required.set(e.exerciseId,new Set());
                if(e.prescription?.legacyLoadingConvention)required.get(e.exerciseId).add(e.prescription.legacyLoadingConvention);
                else if(e.prescription?.loadingMode==='bodyweight')required.get(e.exerciseId).add('bodyweight');
            }
        const movementChoices=EXERCISES.map(e=>({id:e.id,name:e.name??e.id}));
        const requiredMovements=[...required.keys()].sort().map(id=>({
            ...(movementChoices.find(e=>e.id===id)??{id,name:id}),loadingConventions:[...required.get(id)].sort()
        }));
        const captured=await captureLegacySettings(storage);
        if(captured.status!=='legacy_settings_captured')return captured;
        const stock=await reviewLegacyGymStock(captured);
        if(stock.status!=='legacy_gym_stock_review')return stock;
        const data=JSON.parse(original.store),empty=x=>x===null||x===undefined||x==='';
        if(!Array.isArray(data.bwLog??[])||!object(data.measurements??{})||
            Object.values(data.measurements??{}).some(x=>!Array.isArray(x)))
            return fail('LEGACY_PROFILE_FIELDS_REQUIRE_REVIEW');
        const weights=data.bwLog??[],measurements=Object.entries(data.measurements??{}).flatMap(([site,rows])=>
            rows.map(r=>({site,observedAt:r?.date,value:r?.v,unit:r?.unit??null})));
        const profilePresent=['bodyweight','sex','birth','age'].some(k=>!empty(data[k]))||
            weights.length>0||Object.keys(data.measurements??{}).length>0;
        const missingWeightUnits=weights.filter(r=>empty(r?.unit)).map(r=>({observedAt:r?.date,value:r?.w}));
        const missingMeasurementUnits=measurements.filter(r=>empty(r.unit)).map(({site,observedAt,value})=>({site,observedAt,value}));
        const blockers=[];
        const validDate=x=>Number.isSafeInteger(x)&&x>0&&x<=8640000000000000;
        if(weights.some(r=>!validDate(r?.date)||!empty(r.unit)&&!units.includes(r.unit))||
            measurements.some(r=>!validDate(r.observedAt)||!empty(r.unit)&&!['in','cm','lb','kg'].includes(r.unit)))
            blockers.push('LEGACY_PROFILE_SOURCE_REPAIR_REQUIRED');
        if(!empty(data.bodyweight)&&!empty(data.unit)&&!units.includes(data.unit))
            blockers.push('LEGACY_PROFILE_DISPLAY_UNIT_SOURCE_REPAIR_REQUIRED');
        if(stock.gyms.some(g=>g.issues.some(i=>i.kind==='rack')))
            blockers.push('LEGACY_RACK_SOURCE_REPAIR_REQUIRED');
        // Identity-only observations. These are not verified progression
        // receipts or available stock. Exact old attachment scope is reused
        // only when completed sets consistently recorded that scope.
        const scopeKey=s=>key(s)&&!['__legacy_machine__','__unknown_gym__'].includes(s);
        const historyScopes=new Map();
        for(const record of Array.isArray(data.history)?data.history:[]){
            for(const [legacyExerciseId,perf] of Object.entries(object(record?.perf)?record.perf:{})){
                for(const set of Array.isArray(perf?.sets)?perf.sets:[]){
                    if(set?.done!==true||set.warm||set.sub)continue;
                    const values=xs=>[...new Set(xs.filter(v=>v!==undefined&&v!==null))];
                    const gymIds=values([record.gymId,perf.gymId,set.gymId]),attachments=values([perf.attachmentId,set.attachmentId,perf.prescription?.attachmentId]),
                        modes=values([perf.loadingMode,set.loadingMode,perf.prescription?.loadingMode]);
                    const instanceId=set.machineInstanceId??perf.machineInstanceId;
                    if(gymIds.length!==1||!scopeKey(gymIds[0])||!scopeKey(instanceId)||attachments.length!==1||
                        !scopeKey(attachments[0])||modes.length!==1||!key(modes[0])||!key(legacyExerciseId))continue;
                    const scope={legacyExerciseId,instanceId,attachmentId:attachments[0],loadingConvention:modes[0]};
                    const list=historyScopes.get(gymIds[0])??new Map();
                    list.set(JSON.stringify(scope),scope);historyScopes.set(gymIds[0],list);
                }
            }
        }
        const proposal={schemaVersion:1,sourceFingerprint:captured.packet.sourceFingerprint,continuityFingerprint,
            gym:{defaultGymId:stock.defaultGymId,sourceUnit:captured.packet.unit,gyms:stock.gyms.map(({gymId,label,equipment,stocks,machineVariants,issues})=>
                ({gymId,label,equipment,stocks,machineVariants,issues,historyScopes:[...(historyScopes.get(gymId)?.values()??[])]}))},
            requiredMovements,movementChoices,
            injuries:{count:captured.packet.injuryLog.length},
            profile:{present:profilePresent,currentWeight:empty(data.bodyweight)?null:{value:data.bodyweight,unit:data.unit??null},
                reference:data.sex??null,birth:data.birth??null,age:data.age??null,
                needsBirthReview:empty(data.birth)&&!empty(data.age),needsProfileUnit:!empty(data.bodyweight)&&empty(data.unit),
                weightCount:weights.length,measurementCount:measurements.length,missingWeightUnits,missingMeasurementUnits},
            blockers,mayWrite:false};
        const reviewFingerprint=await fingerprint(proposal);
        if(!owned()||!sameSource(original,raw(storage))||captured.packet.sourceFingerprint!==await fingerprint(original))
            return fail('LEGACY_SETTINGS_SOURCE_STALE');
        return {status:'initial_transfer_settings_review',proposal,reviewFingerprint,mayWrite:false,activationBlocked:true};
    }catch{return fail('LEGACY_SETTINGS_REVIEW_FAILED');}
}
function sameSource(a,b){return a.store===b.store&&a.live===b.live;}

// Compile the reviewed gym drafts into the transfer's settings.gym. Shared by
// the settings panel and the automatic upgrade, so both send the same shape.
export function compileTransferGyms(p,drafts,defaultGymId){
    const compatible=(s,c)=>legacyStockCompatible(s,c)||deferredStockCompatible(s,c??[]);
    if(!p.gym.gyms.length)return null;
    const mappings=[],resolutions=[],gyms=[];
    for(const old of p.gym.gyms){
        const g=drafts[old.gymId],movements=[],mapped=new Set();
        for(const m of old.machineVariants){
            const c=g.machineChoices[m.exerciseId]??{};
            if(!c.exerciseId)throw Error('Choose the canonical movement for '+m.exerciseId);
            mapped.add(c.exerciseId);mappings.push({gymId:g.id,legacyExerciseId:m.exerciseId,exerciseId:c.exerciseId});
            const variants=m.instances.map(v=>{
                const q=c.variants?.[v.id]??{},attachment=q.attachment?.trim();
                if(!q.stockId||!attachment)throw Error('Choose inventory and attachment for '+v.label);
                const remaining=p.requiredMovements.find(x=>x.id===c.exerciseId);
                if(v.active!==false&&remaining&&!compatible(g.stocks.find(s=>s.id===q.stockId),remaining.loadingConventions))throw Error('Incompatible stock for '+v.label);
                return {id:v.id,label:v.label,active:v.active!==false,stockId:q.stockId,attachments:[attachment],defaultAttachmentId:attachment};
            });
            movements.push({exerciseId:c.exerciseId,variants,defaultId:m.defaultId,legacyHistoryMachineId:m.legacyHistoryMachineId});
        }
        for(const issue of old.issues){
            const c=g.resolutions[JSON.stringify([issue.kind,issue.id])]??{};
            if(!c.stockId||!c.note?.trim())throw Error('Resolve '+issue.id+' at '+g.label);
            resolutions.push({gymId:g.id,kind:issue.kind,id:issue.id,stockId:c.stockId,note:c.note.trim()});
        }
        for(const m of p.requiredMovements){
            if(mapped.has(m.id))continue;
            const c=g.bindings[m.id]??{},name=c.name?.trim(),attachment=c.attachment?.trim();
            if(!c.stockId&&!name&&!attachment&&g.id!==defaultGymId)continue;
            if(!c.stockId||!name||!attachment)throw Error('Configure '+m.name+' at '+g.label);
            if(!compatible(g.stocks.find(s=>s.id===c.stockId),m.loadingConventions))throw Error('Incompatible stock for '+m.name+' at '+g.label);
            const instance=c.variantId??'reviewed';
            movements.push({exerciseId:m.id,defaultId:instance,variants:[{id:instance,label:name,active:true,stockId:c.stockId,attachments:[attachment],defaultAttachmentId:attachment}]});
        }
        if(g.id===defaultGymId&&p.requiredMovements.some(m=>!movements.some(x=>x.exerciseId===m.id&&x.defaultId!==null)))
            throw Error('Every remaining movement needs an active default binding.');
        gyms.push({id:g.id,label:g.label,active:true,equipment:g.equipment,stocks:g.stocks,movements});
    }
    if(!gyms.some(g=>g.id===defaultGymId))throw Error('Choose the default gym.');
    return {gyms,defaultGymId,mappings,resolutions};
}
