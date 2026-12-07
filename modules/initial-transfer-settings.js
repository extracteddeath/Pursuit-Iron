import {createElement as h,useState,useRef,useEffect} from 'react';
import {UiAction,UiField} from './ui-primitives.js';
import {exactCanonicalExerciseId} from './next-engine/shell-projection.js';
import {resolveLoadInventory,legacyStockCompatible,validDeferredInventory,deferredStockCompatible} from '../rewrite-engine/load-inventory.mjs';
import {prepareAutomaticGymDraft} from '../rewrite-engine/legacy-settings.mjs';

const reason=x=>String(x??'Unknown reason').replaceAll('_',' ').toLowerCase();
const label=x=>String(x??'').replaceAll('_',' ');
const field=(name,value,change,disabled,type='text',extra={})=>h('label',null,name,h(UiField,{type,value,disabled,onChange:e=>change(e.target.value),...extra}));
const select=(name,value,options,change,disabled)=>options.length===0?h('div',null,h('p',null,name+': no compatible saved inventory. Only add stock if the actual weights are known.')):h('label',null,name,h(UiField,{as:'select',value:value??'',disabled,onChange:e=>change(e.target.value)},
    h('option',{value:''},'Choose…'),options.map(([v,t])=>h('option',{key:v,value:v},t))));
const action=(name,onClick,disabled=false,variant='tonal')=>h(UiAction,{type:'button',variant,disabled,onClick},name);
const pairs=x=>x.split(',').map(s=>s.trim()).filter(Boolean).map(s=>{const [w,n,...extra]=s.split(':');
    return {weight:w.trim()?Number(w):null,pairs:n?.trim()&&!extra.length?Number(n):null};});
const loads=x=>x.split(',').map(s=>s.trim()).filter(Boolean).map(Number);
const num=x=>x.trim()===''?null:Number(x);
const id=()=>crypto.randomUUID();
const safeDate=t=>Number.isFinite(t)?new Date(t).toLocaleDateString():String(t??'Unknown date');
const compatible=(s,c)=>legacyStockCompatible(s,c)||deferredStockCompatible(s,c??[]);
const stockChoices=(g,conventions)=>g.stocks.filter(s=>!conventions?.length||compatible(s,conventions)).map(s=>[s.id,s.label+(validDeferredInventory(s.inventory)?' · configure later':' ('+s.inventory.unit+' · '+label(s.inventory.kind)+')')]);
const sharedLoadConventions=['barbell_total','dumbbell_per_hand','smith_total'];
function SharedStockAssignment({gym,required,mapped,disabled,onApply}){
    const [convention,setConvention]=useState(''),[stockId,setStockId]=useState('');
    const [name,setName]=useState(''),[attachment,setAttachment]=useState('');
    // Deliberately fill only unconfigured movements with one exact
    // convention. Never apply to saved variants, machine/cable stacks,
    // or overwrite a movement-specific choice.
    const remaining=required.filter(m=>!mapped.has(m.id)&&m.loadingConventions?.length===1&&
        m.loadingConventions[0]===convention&&!Object.values(gym.bindings[m.id]??{}).some(Boolean));
    const available=gym.stocks.filter(s=>convention==='barbell_total'?s.inventory.kind==='barbell':
        convention==='smith_total'?s.inventory.kind==='smith':
        convention==='dumbbell_per_hand'?['exact','grid'].includes(s.inventory.kind):false);
    const ready=remaining.length&&available.some(s=>s.id===stockId)&&name.trim()&&attachment.trim();
    return h('details',{'data-shared-stock-review':true},h('summary',null,'Assign a verified shared free-weight inventory'),
        h('p',null,'Use only when these movements genuinely share the same physical equipment and attachment. Already configured movements and saved machine identities are not changed.'),
        select('Load convention',convention,sharedLoadConventions.map(c=>[c,label(c)]),v=>{setConvention(v);setStockId('');},disabled),
        select('Verified shared inventory',stockId,stockChoices({...gym,stocks:available}),v=>{
            setStockId(v);const chosen=available.find(s=>s.id===v);if(chosen&&!name.trim())setName(chosen.label);
        },disabled),
        field('Shared physical equipment name',name,setName,disabled),
        field('Shared attachment ID',attachment,setAttachment,disabled),
        h('p',null,remaining.length+' unconfigured movements: '+remaining.map(m=>m.name).join(', ')),
        action('Assign reviewed shared stock',()=>onApply(Object.fromEntries(remaining.map(m=>[m.id,{stockId,name:name.trim(),attachment:attachment.trim()}]))),
            disabled||!ready));
}
function StockSummary({stock}){
    const i=stock.inventory;
    if(validDeferredInventory(i))return h('p',null,stock.label+' · configure later; no weight inventory assumed');
    return h('p',null,stock.label+' · '+(i.kind==='grid'?i.minimum+'–'+i.maximum+' in '+i.increment+' increments':
        i.kind==='exact'?i.loads.join(', '):'bar '+i.barWeight+'; pairs '+i.platePairs.map(p=>p.weight+':'+p.pairs).join(', '))+' '+i.unit);
}
function NewStock({onAdd,disabled}){
    const [name,setName]=useState(''),[kind,setKind]=useState(''),[unit,setUnit]=useState('');
    const [min,setMin]=useState(''),[max,setMax]=useState(''),[inc,setInc]=useState(''),[raw,setRaw]=useState(''),[bar,setBar]=useState('');
    const inventory=kind==='grid'?{kind,unit,minimum:num(min),maximum:num(max),increment:num(inc)}:
        kind==='exact'?{kind,unit,loads:loads(raw)}:{kind,unit,barWeight:num(bar),platePairs:pairs(raw)};
    const ready=name.trim()&&name.trim().length<=80&&kind&&unit&&resolveLoadInventory(inventory).status==='inventory_ready';
    return h('details',null,h('summary',null,'Add actual available load inventory'),
        field('Inventory name',name,setName,disabled),
        select('Inventory type',kind,[['grid','Regular weight increments'],['exact','Exact available weights'],['barbell','Barbell + plate pairs'],['smith','Smith + plate pairs']],v=>{setKind(v);setRaw('');},disabled),
        select('Weight unit',unit,[['lb','lb'],['kg','kg']],setUnit,disabled),
        kind==='grid'&&h('div',null,field('Minimum',min,setMin,disabled,'number',{min:0,step:'.01'}),field('Maximum',max,setMax,disabled,'number',{min:0,step:'.01'}),field('Increment',inc,setInc,disabled,'number',{min:0,step:'.01'})),
        kind==='exact'&&field('Actual available weights, comma separated',raw,setRaw,disabled),
        ['barbell','smith'].includes(kind)&&h('div',null,field('Effective bar weight',bar,setBar,disabled,'number',{min:0,step:'.01'}),
            field('Plate weight : number of pairs, comma separated',raw,setRaw,disabled)),
        action('Add reviewed inventory',()=>{onAdd({id:id(),label:name.trim(),inventory});setName('');setKind('');setUnit('');setMin('');setMax('');setInc('');setRaw('');setBar('');},disabled||!ready));
}
function MissingBarWeight({issue,disabled,onConfirm}){
    const [mass,setMass]=useState('');
    const inventory={kind:issue.id,unit:issue.partialBar.unit,barWeight:num(mass),
        platePairs:structuredClone(issue.partialBar.platePairs)};
    const ready=mass.trim()!==''&&resolveLoadInventory(inventory).status==='inventory_ready';
    return h('div',{'data-transfer-partial-bar':issue.id},
        h('p',null,'Saved plate counts: '+inventory.platePairs.map(p=>p.weight+':'+p.pairs).join(', ')+' '+inventory.unit+'. No effective bar weight was saved.'),
        field('Actual effective '+issue.id+' weight ('+inventory.unit+')',mass,setMass,disabled,'number',{min:0,step:'.01'}),
        action('Use confirmed bar weight and saved plate counts',()=>onConfirm({id:id(),label:issue.id+' · reviewed',inventory}),
            disabled||!ready));
}
function GymReview({source,gym,required,movements,disabled,onChange,isDefault}){
    const update=patch=>onChange({...gym,...patch});
    const changeMapping=(oldId,patch)=>update({machineChoices:{...gym.machineChoices,[oldId]:{...gym.machineChoices[oldId],...patch}}});
    const changeVariant=(oldId,variantId,patch)=>{
        const m=gym.machineChoices[oldId]??{},v=m.variants??{};
        changeMapping(oldId,{variants:{...v,[variantId]:{...v[variantId],...patch}}});
    };
    const mapped=new Set(Object.values(gym.machineChoices).map(m=>m.exerciseId).filter(Boolean));
    const resolvedIssue=issue=>{const c=gym.resolutions[JSON.stringify([issue.kind,issue.id])];return !!(c?.stockId&&c.note?.trim());};
    const resolvedMachine=m=>{const c=gym.machineChoices[m.exerciseId];return !!c?.exerciseId&&m.instances.every(v=>c.variants?.[v.id]?.stockId&&c.variants[v.id].attachment?.trim());};
    const resolvedBinding=m=>{const c=gym.bindings[m.id];return !!(c?.stockId&&c.name?.trim()&&c.attachment?.trim());};
    const unresolved=source.issues.filter(i=>!resolvedIssue(i)).length+source.machineVariants.filter(m=>!resolvedMachine(m)).length+required.filter(m=>isDefault&&!mapped.has(m.id)&&!resolvedBinding(m)).length;
    return h('details',{open:unresolved>0,'data-transfer-gym':source.gymId},h('summary',null,source.label+' · '+(unresolved?unresolved+' remaining equipment decisions':'Saved equipment ready')),
        h('p',null,'Matching saved equipment is selected automatically. An unspecified legacy attachment is kept as its original scope. Review only missing or conflicting information.'),
        h('p',null,gym.stocks.filter(s=>validDeferredInventory(s.inventory)).length+' incomplete inventories will be configured later.'),
        h('details',null,h('summary',null,'Saved inventory details'),gym.stocks.map(s=>h(StockSummary,{key:s.id,stock:s}))),
        h(NewStock,{disabled,onAdd:s=>update({stocks:[...gym.stocks,s]})}),
        source.issues.map(issue=>{
            const key=JSON.stringify([issue.kind,issue.id]),c=gym.resolutions[key]??{};
            const change=patch=>update({resolutions:{...gym.resolutions,[key]:{...c,...patch}}});
            return h('fieldset',{key,'data-transfer-stock-issue':issue.kind+':'+issue.id},h('legend',null,label(issue.kind)+' · '+issue.id),
                h('p',null,reason(issue.reason)+(issue.value!==undefined?' · '+issue.value+' '+(issue.unit??''):'')),
                issue.partialBar&&!c.stockId&&h(MissingBarWeight,{issue,disabled,onConfirm:s=>update({
                    stocks:[...gym.stocks,s],resolutions:{...gym.resolutions,[key]:{...c,stockId:s.id,
                        note:'Confirmed effective bar weight in '+s.inventory.unit+'; retained saved plate counts.'}}})}),
                select('Reviewed inventory',c.stockId,stockChoices(gym),stockId=>change({stockId}),disabled),
                field('How you verified the stock',c.note??'',note=>change({note}),disabled));
        }),
        source.machineVariants.map(m=>{
            const c=gym.machineChoices[m.exerciseId]??{};
            return h('fieldset',{key:m.exerciseId,'data-transfer-machine':m.exerciseId},h('legend',null,'Saved machine: '+m.exerciseId),
                select('Canonical movement',c.exerciseId,movements.map(x=>[x.id,x.name]),exerciseId=>changeMapping(m.exerciseId,{exerciseId}),disabled),
                h('p',null,'Saved default: '+(m.defaultId??'none')+' · History association: '+(m.legacyHistoryMachineId??'none')),
                m.instances.map(v=>{
                    const q=c.variants?.[v.id]??{};
                    return h('div',{key:v.id,'data-transfer-machine-variant':v.id},h('strong',null,v.label+(v.active===false?' (retired)':'')),
                        v.loading&&h('p',null,'Saved loading: '+Object.entries(v.loading).map(([k,val])=>k+' '+val).join(', ')),
                        select('Actual inventory',q.stockId,stockChoices(gym,v.active!==false?required.find(x=>x.id===c.exerciseId)?.loadingConventions:undefined),stockId=>changeVariant(m.exerciseId,v.id,{stockId}),disabled),
                        field('Attachment ID (e.g. none, rope, straight-bar)',q.attachment??'',attachment=>changeVariant(m.exerciseId,v.id,{attachment}),disabled));
                }));
        }),
        h(SharedStockAssignment,{gym,required,mapped,disabled,onApply:bindings=>update({bindings:{...gym.bindings,...bindings}})}),
        h('details',null,h('summary',null,'Remaining workout movements · '+required.filter(m=>!mapped.has(m.id)).length),
            h('p',null,'Choose a physical inventory and attachment for each movement you use at this gym. All remaining movements must be configured at the default gym. A bodyweight-only inventory can explicitly contain zero.'),
            required.filter(m=>!mapped.has(m.id)).map(m=>{
                const c=gym.bindings[m.id]??{},change=patch=>update({bindings:{...gym.bindings,[m.id]:{...c,...patch}}});
                return h('fieldset',{key:m.id,'data-transfer-movement':m.id,'data-transfer-load-conventions':m.loadingConventions?.join(',')??''},h('legend',null,m.name),
                    h('p',null,'Saved load convention: '+(m.loadingConventions??[]).map(label).join(' / ')),
                    select('Actual inventory',c.stockId,stockChoices(gym,m.loadingConventions),stockId=>change({stockId}),disabled),
                    field('Physical equipment name',c.name??'',name=>change({name}),disabled),
                    field('Attachment ID',c.attachment??'',attachment=>change({attachment}),disabled));
            })));
}
function compileGyms(p,drafts,defaultGymId){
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
export function InitialTransferSettingsPanel({review,continuityIntent,reviewAssembly,saveAssembly,onSaved,onBusyChange,automaticReview=false}){
    const p=review.proposal,profile=p.profile;
    const defaultId=p.gym.defaultGymId??(p.gym.gyms.length===1?p.gym.gyms[0].gymId:'');
    const automaticDraft=(g,isDefault)=>prepareAutomaticGymDraft(g,p.movementChoices,p.requiredMovements,
        exactCanonicalExerciseId,p.gym.sourceUnit,isDefault);
    const [gyms,setGyms]=useState(()=>Object.fromEntries(p.gym.gyms.map(g=>{
        const draft=automaticDraft(g,g.gymId===defaultId);
        if(automaticReview)return [g.gymId,draft];
        // Advanced/manual review remains explicit. In particular, do not
        // replace a user's manually verified inventory or attachment.
        return [g.gymId,{...draft,stocks:structuredClone(g.stocks),
            machineChoices:Object.fromEntries(Object.entries(draft.machineChoices).map(([id,c])=>[id,{exerciseId:c.exerciseId}])),
            resolutions:{},bindings:{}}];
    })));
    const [defaultGym,setDefaultGym]=useState(defaultId);
    const [detailsOpen,setDetailsOpen]=useState(false);
    const changeDefaultGym=value=>{
        if(automaticReview){
            const source=p.gym.gyms.find(g=>g.gymId===value);
            if(source){
                const fresh=automaticDraft(source,true);
                setGyms(old=>({...old,[value]:{...old[value],
                    stocks:[...old[value].stocks,...fresh.stocks.filter(s=>!old[value].stocks.some(x=>x.id===s.id))],
                    bindings:{...fresh.bindings,...old[value].bindings}}}));
            }
        }
        setDefaultGym(value);
    };
    // Preservation is the default, never a deletion choice. The exact
    // reviewed assembly and its explicit approval still own the write.
    const [injuries,setInjuries]=useState(p.injuries.count===0?'none':'yes'),[profileConsent,setProfileConsent]=useState(profile.present?'yes':'none');
    const [profileUnit,setProfileUnit]=useState(''),[birthMode,setBirthMode]=useState('archive'),[birth,setBirth]=useState('');
    const [weights,setWeights]=useState({}),[measurements,setMeasurements]=useState({});
    const [assembly,setAssembly]=useState(null),[intent,setIntent]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(null);
    const running=useRef(false),[operationId]=useState(()=>id()),[at]=useState(()=>Date.now());
    const locked=busy||!!assembly;
    const clear=()=>{setAssembly(null);setIntent(null);setError(null);};
    const makeSettings=()=>{
        if(p.blockers.length)throw Error('Check the saved settings that need attention before continuing.');
        if(p.injuries.count&&injuries!=='yes')throw Error('Review preservation of the recorded injuries.');
        let q=null;
        if(profile.present){
            if(profileConsent!=='yes')throw Error('Review preservation of the profile and measurements.');
            if(profile.needsProfileUnit&&!profileUnit)throw Error('Choose whether your saved bodyweight is in pounds or kilograms.');
            if(profile.needsBirthReview&&(!birthMode||birthMode==='date'&&!birth))throw Error('Resolve the age-only profile.');
            if(profile.missingWeightUnits.some(r=>!weights[r.observedAt])||profile.missingMeasurementUnits.some(r=>!measurements[JSON.stringify([r.site,r.observedAt])]))
                throw Error('Choose the units for the saved weigh-ins or measurements shown below.');
            q={at,missingWeightUnits:profile.missingWeightUnits.map(r=>({observedAt:r.observedAt,unit:weights[r.observedAt]})),
                missingMeasurementUnits:profile.missingMeasurementUnits.map(r=>({site:r.site,observedAt:r.observedAt,unit:measurements[JSON.stringify([r.site,r.observedAt])]})),
                ...(profile.needsProfileUnit?{missingProfileUnit:profileUnit}:{}),
                ...(profile.needsBirthReview?{reviewedBirthDate:birthMode==='date'?birth:null}:{})};
        }
        return {gym:compileGyms(p,gyms,defaultGym),injuries:p.injuries.count>0,profile:q};
    };
    const run=async(save)=>{
        if(running.current)return;
        running.current=true;setBusy(true);onBusyChange?.(true);setError(null);
        try{
            if(save){
                const r=await saveAssembly({request:intent,review:assembly,approval:{accepted:true,fingerprint:assembly.approvalFingerprint},
                    ...(automaticReview&&assembly.activationSummary?{activate:{accepted:true,summary:assembly.activationSummary}}:{})});
                if(['initial_transfer_saved','initial_transfer_already_saved','initial_transfer_activated'].includes(r.status)||r.reloadRequired){onSaved();return;}
                setError(reason(r.reason));return;
            }
            const request={...continuityIntent,settingsFingerprint:review.reviewFingerprint,operationId,settings:makeSettings()};
            const r=await reviewAssembly(request);
            if(r.status==='initial_transfer_assembly_review'){setAssembly(r);setIntent(request);}
            else setError(reason(r.reason)+(r.detail?' · '+JSON.stringify(r.detail):''));
        }catch(e){setError(String(e?.message??e));}
        finally{running.current=false;setBusy(false);onBusyChange?.(false);}
    };
    const attemptedAutomatic=useRef(false);
    useEffect(()=>{if(!automaticReview||attemptedAutomatic.current)return;attemptedAutomatic.current=true;try{makeSettings();}catch{return;}void run(false);},[automaticReview]);
    let exception=null;
    try{makeSettings();}catch(e){exception=String(e?.message??e);}
    const pendingStock=Object.values(gyms).reduce((n,g)=>n+g.stocks.filter(s=>validDeferredInventory(s.inventory)&&!s.inventory.scope.startsWith('limit:')).length,0);
    let gymException=null;
    try{compileGyms(p,gyms,defaultGym);}catch(e){gymException=String(e?.message??e);}
    const profileException=profile.present&&(profile.needsProfileUnit&&!profileUnit||profile.needsBirthReview&&birthMode==='date'&&!birth||
        profile.missingWeightUnits.some(r=>!weights[r.observedAt])||profile.missingMeasurementUnits.some(r=>!measurements[JSON.stringify([r.site,r.observedAt])]));
    const gymFields=h('div',null,
        h('h4',null,'Gyms and equipment'),
        p.gym.gyms.length? h('div',null,
            select('Default gym',defaultGym,p.gym.gyms.map(g=>[g.gymId,g.label]),changeDefaultGym,locked||p.gym.defaultGymId!==null),
            p.gym.gyms.map(g=>h(GymReview,{key:g.gymId,source:g,gym:gyms[g.gymId],required:p.requiredMovements,
                movements:p.movementChoices,isDefault:g.gymId===defaultGym,disabled:locked,onChange:next=>setGyms(old=>({...old,[g.gymId]:next}))})))
            :h('p',null,'No saved gyms. Equipment must be configured before issuing a replacement workout.'));
    const profileFields=h('div',null,
        h('h4',null,'Injury history'),
        h('p',null,p.injuries.count+' saved injury records'+(p.injuries.count?' · Keep all':'') ),
        p.injuries.count>0&&select('Preserve injury history',injuries,[['yes','Keep all saved injury records']],setInjuries,locked),
        h('h4',null,'Training profile'),
        profile.present?h('div',null,
            h('p',null,profile.weightCount+' dated weigh-ins · '+profile.measurementCount+' measurements · Keep all reviewed records'),
            profile.currentWeight&&h('p',null,'Current saved bodyweight: '+profile.currentWeight.value+' '+(profile.currentWeight.unit??'(unit missing)')),
            profile.needsProfileUnit&&select('Current weight unit',profileUnit,[['lb','lb'],['kg','kg']],setProfileUnit,locked),
            profile.needsBirthReview&&h('div',null,h('p',null,'Saved age: '+profile.age+'; no exact birth date was saved.'),
                select('Age-only profile',birthMode,[['archive','Preserve age in archive, do not invent birthday'],['date','Provide reviewed birth date']],setBirthMode,locked),
                birthMode==='date'&&field('Reviewed date',birth,setBirth,locked,'date')),
            profile.missingWeightUnits.map(r=>h('div',{key:r.observedAt},select('Weigh-in '+safeDate(r.observedAt)+' · '+r.value,weights[r.observedAt],[['lb','lb'],['kg','kg']],
                unit=>setWeights(old=>({...old,[r.observedAt]:unit})),locked))),
            profile.missingMeasurementUnits.map(r=>{const key=JSON.stringify([r.site,r.observedAt]);return h('div',{key},select(label(r.site)+' '+safeDate(r.observedAt)+' · '+r.value,measurements[key],[['in','inches'],['cm','cm']],
                unit=>setMeasurements(old=>({...old,[key]:unit})),locked));}),
            select('Preserve profile and history',profileConsent,[['yes','Keep all reviewed profile and measurement data']],setProfileConsent,locked)):h('p',null,'No saved profile records.'));
    return h('section',{'data-initial-transfer-settings':true},h('h3',null,automaticReview?'Your saved settings':'Review saved settings'),
        automaticReview&&h('p',null,p.gym.gyms.length+' saved gyms · '+p.injuries.count+' injury records · '+profile.weightCount+' weigh-ins · '+profile.measurementCount+' measurements. Existing records are kept.'),
        automaticReview&&pendingStock>0&&h('p',{'data-deferred-stock-summary':true},pendingStock+' equipment weight lists are incomplete. You can set them up later. Your saved machines stay in place, and you will confirm the weights you actually use before training.'),
        automaticReview&&exception?h('p',{role:'alert'},exception):null,
        automaticReview?h('div',null,
            p.blockers.map(x=>h('p',{key:x,role:'alert'},reason(x))),
            profileException&&h('div',{'data-profile-exception-review':true},
                profile.needsProfileUnit&&!profileUnit&&select('Current weight unit',profileUnit,[['lb','lb'],['kg','kg']],setProfileUnit,locked),
                profile.needsBirthReview&&birthMode==='date'&&!birth&&field('Reviewed date',birth,setBirth,locked,'date'),
                profile.missingWeightUnits.filter(r=>!weights[r.observedAt]).map(r=>h('div',{key:r.observedAt},select('Weigh-in '+safeDate(r.observedAt)+' · '+r.value,weights[r.observedAt],[['lb','lb'],['kg','kg']],unit=>setWeights(old=>({...old,[r.observedAt]:unit})),locked))),
                profile.missingMeasurementUnits.filter(r=>!measurements[JSON.stringify([r.site,r.observedAt])]).map(r=>{const key=JSON.stringify([r.site,r.observedAt]);return h('div',{key},select(label(r.site)+' '+safeDate(r.observedAt)+' · '+r.value,measurements[key],[['in','inches'],['cm','cm']],unit=>setMeasurements(old=>({...old,[key]:unit})),locked));})),
            gymException&&h('p',{'data-gym-exception-review':true},'Please check this equipment detail before upgrading: '+gymException),
            h('details',{open:detailsOpen,onToggle:e=>setDetailsOpen(e.currentTarget.open)},
                h('summary',null,gymException?'Resolve equipment exception':'Optional detailed settings review'),detailsOpen&&h('div',null,gymFields,profileFields))):
            h('div',null,p.blockers.map(x=>h('p',{key:x,role:'alert'},reason(x))),gymFields,profileFields),
        error&&h('p',{role:'alert'},error),
        !assembly&&action(automaticReview&&busy?'Preparing upgrade…':'Review complete transfer',()=>run(false),busy||p.blockers.length>0,'primary'),
        assembly&&h('div',{'data-initial-assembly-review':true},h('h4',null,'Ready to review your upgrade'),
            h('p',null,assembly.proposal.planCount+' plans · '+assembly.proposal.archivedHistoryCount+' saved history records in your original archive'),
            assembly.activationSummary&&h('div',null,
                h('p',null,'Current plan: '+(assembly.activationSummary.selectedPlan?.name??'Choose a plan after upgrade')),
                assembly.activationSummary.nextWorkout&&h('p',null,'Next workout: '+assembly.activationSummary.nextWorkout.intent+' · '+assembly.activationSummary.nextWorkout.workingSets+' working sets')),
            h('p',null,automaticReview&&assembly.activationSummary?
                'Select Upgrade engine to switch to the new training engine. Your original saved data stays intact. You can set up missing equipment weights later; the app only uses weights you confirm.':
                'This saves your reviewed training without switching engines. Next, confirm your current program and next workout before upgrading. Your original saved data stays intact.'),
            action(automaticReview&&assembly.activationSummary?'Upgrade engine':'Save and review activation',()=>run(true),busy,'primary'),
            action('Cancel complete review',clear,busy)));
}
