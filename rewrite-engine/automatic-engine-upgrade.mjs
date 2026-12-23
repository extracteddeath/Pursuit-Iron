// Automatic upgrade from the original engine (B1114, owner request).
//
// Runs the existing exclusive transfer review end to end with the choices a
// person would make on the recommended path, then activates the new engine.
// Nothing here bypasses a check: every step is the same review the upgrade
// screen uses, each approval is bound to the exact fingerprint just shown by
// the engine, and the original saved data (wpb:v1) stays untouched as the
// archive. If any step refuses, the upgrade stops before activation and the
// app keeps running on the original engine with the manual review available.
//
// Choices made automatically:
// - the active program or cycle and every other saved program or cycle that
//   can carry over: preserve the remaining training (upper RIR, saved warm-up
//   choice, reviewed representations kept, flexible calendar);
// - completed cycles: kept in the archive only;
// - inactive cycles or programs the new engine cannot replay, and saved quick
//   workouts the library no longer shows: kept in the archive only;
// - unsaved program drafts: kept in the archive;
// - gyms, equipment, injuries and profile: the automatic equipment transfer,
//   with the profile's own unit for any weigh-in that has none.
import {compileTransferGyms,prepareAutomaticGymDraft} from './legacy-settings.mjs';
import {exactCanonicalExerciseId} from '../modules/next-engine/shell-projection.js';
import {fingerprint} from './plan-operations.mjs';

export const AUTOMATIC_UPGRADE_KEY='pi:auto-engine-upgrade';
// Bump when the carry-over can accept data it refused before, so a refusal
// remembered by an older build gets exactly one new attempt.
// v2: strength rows saved below the catalog rep window carry over.
// v3: other rows outside the window carry over as their overlap with it.
// v4: rows with a saved per-set effort profile carry over as that overlap too.
// v5: a gym rack list saved without a unit is read as kg, as the original app reads it.
// v6: a pin to a program no longer saved resolves as the original app shows it.
export const AUTOMATIC_UPGRADE_POLICY='automatic-upgrade-v6';
const refused=(reason,detail)=>({status:'automatic_upgrade_refused',reason,...(detail===undefined?{}:{detail})});
const localDate=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');

// A source that should not become a training plan: kept in the archive.
function archiveChoice(s){
    if(s.kind==='cycle'&&s.completedArchiveReady)return {kind:s.kind,sourceId:s.id,disposition:'archive_completed_cycle'};
    if(s.current)return null;
    if(s.kind==='cycle'&&s.inactiveArchiveReady)return {kind:s.kind,sourceId:s.id,disposition:'archive_incompatible_inactive_cycle'};
    if(s.kind==='program'&&s.programArchiveReady&&(s.hiddenQuickWorkout||s.issues.length))
        return {kind:s.kind,sourceId:s.id,disposition:'archive_inactive_program'};
    return null;
}
function carryChoice(s,timeZone){
    const currentWeekMode=s.nextWorkout?.currentWeekMode??'include_unstarted';
    return {kind:s.kind,sourceId:s.id,disposition:'migrate_suffix',currentWeekMode,engineRirResolution:'upper',
        includeWarmups:s.savedWarmupChecklist!=='no',manualRirMode:'preserve_range',effortProfileMode:'reviewed_profile',
        techniqueMigrationMode:'engine_managed',advancedProgressionMode:'reviewed_preservation',
        repRangeMigrationMode:'reviewed_preservation',...(currentWeekMode==='include_remaining'?{currentWeekTimeZone:timeZone}:{})};
}
// Inactive source whose carry-over failed: keep it in the archive instead.
function fallbackArchive(s){
    if(s.current)return null;
    if(s.kind==='program'&&s.programArchiveReady)return {kind:s.kind,sourceId:s.id,disposition:'archive_inactive_program'};
    if(s.kind==='cycle'&&s.inactiveArchiveReady)return {kind:s.kind,sourceId:s.id,disposition:'archive_incompatible_inactive_cycle'};
    return null;
}

export function automaticTransferSettings(review){
    const p=review.proposal,profile=p.profile;
    if(p.blockers.length)return refused('TRANSFER_SETTINGS_SOURCE_REPAIR_REQUIRED',p.blockers);
    const defaultId=p.gym.defaultGymId??(p.gym.gyms.length===1?p.gym.gyms[0].gymId:p.gym.gyms[0]?.gymId??'');
    const drafts=Object.fromEntries(p.gym.gyms.map(g=>[g.gymId,prepareAutomaticGymDraft(g,p.movementChoices,p.requiredMovements,
        exactCanonicalExerciseId,p.gym.sourceUnit,g.gymId===defaultId)]));
    let gym;
    try{gym=compileTransferGyms(p,drafts,defaultId);}catch(error){return refused('AUTOMATIC_EQUIPMENT_TRANSFER_UNRESOLVED',String(error?.message??error));}
    let q=null;
    if(profile.present){
        const unit=profile.currentWeight?.unit??p.gym.sourceUnit??null;
        if(!['lb','kg'].includes(unit)&&(profile.needsProfileUnit||profile.missingWeightUnits.length||profile.missingMeasurementUnits.length))
            return refused('AUTOMATIC_PROFILE_UNIT_UNRESOLVED');
        const lengthUnit=unit==='kg'?'cm':'in';
        q={at:Date.now(),missingWeightUnits:profile.missingWeightUnits.map(r=>({observedAt:r.observedAt,unit})),
            // The incumbent stamped lb with inches and kg with centimetres.
            missingMeasurementUnits:profile.missingMeasurementUnits.map(r=>({site:r.site,observedAt:r.observedAt,unit:lengthUnit})),
            ...(profile.needsProfileUnit?{missingProfileUnit:unit}:{}),
            // An age without a birth date stays in the archive; no date is invented.
            ...(profile.needsBirthReview?{reviewedBirthDate:null}:{})};
    }
    return {status:'automatic_transfer_settings',settings:{gym,injuries:p.injuries.count>0,profile:q}};
}

// One startup attempt per carry-over policy. A refusal is about the saved
// plans, and the original app rewrites its store on every logged set, so
// retrying whenever the store changed re-ran the whole review (up to a minute
// on a phone) on nearly every start and stalled the app. Startup now retries
// only when a build changes what the carry-over accepts
// (AUTOMATIC_UPGRADE_POLICY); "Upgrade automatically" on the review page
// always runs it on request.
export async function automaticUpgradeAttempted(storage){
    try{
        const saved=JSON.parse(storage.getItem(AUTOMATIC_UPGRADE_KEY)??'null');
        return !!saved&&saved.policy===AUTOMATIC_UPGRADE_POLICY;
    }catch{return false;}
}
// What a refused attempt left behind, for the original app to show.
export function rememberedUpgradeRefusal(storage=globalThis.localStorage){
    try{const saved=JSON.parse(storage.getItem(AUTOMATIC_UPGRADE_KEY)??'null');
        return saved&&typeof saved.reason==='string'?{reason:saved.reason,detail:saved.detail??null}:null;}catch{return null;}
}
async function rememberAttempt(storage,reason,detail){
    let kept=null;
    try{kept=detail===undefined?null:JSON.parse(JSON.stringify(detail));if(JSON.stringify(kept).length>4000)kept=null;}catch{kept=null;}
    try{storage.setItem(AUTOMATIC_UPGRADE_KEY,JSON.stringify({schemaVersion:1,policy:AUTOMATIC_UPGRADE_POLICY,reason,detail:kept,at:Date.now(),
        source:await fingerprint({store:storage.getItem('wpb:v1'),live:storage.getItem('wpb:live')})}));}catch{/* best effort */}
}

// transfer: the object openExclusiveTransferReview returned (fresh review).
export async function runAutomaticTransfer(transfer,{today=localDate(),timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone,
    operationId=globalThis.crypto.randomUUID()}={}){
    if(transfer?.status!=='exclusive_transfer_review_ready'||typeof transfer.readInventory!=='function')
        return refused('EXCLUSIVE_TRANSFER_REVIEW_REQUIRED');
    const inventory=await transfer.readInventory();
    if(inventory.status!=='initial_transfer_inventory_ready')return refused(inventory.reason??'TRANSFER_INVENTORY_UNRESOLVED');
    if(!inventory.sources.length)return refused('NO_SAVED_TRAINING_TO_UPGRADE');
    const global=inventory.blockers.filter(b=>!['LEGACY_SOURCE_REQUIRES_REVIEW','LEGACY_UNSAVED_PROGRAM_DRAFTS'].includes(b.reason));
    if(global.length)return refused(global[0].reason,global.map(b=>b.reason));
    let choices=inventory.sources.map(s=>archiveChoice(s)??(s.issues.length?null:carryChoice(s,timeZone)));
    const open=inventory.sources.filter((s,i)=>!choices[i]);
    if(open.length)return refused('SOURCE_NEEDS_MANUAL_REVIEW',open.map(s=>({kind:s.kind,name:s.name,issues:s.issues})));
    const drafts=inventory.draftCount?{archiveDraftIds:[...inventory.draftIds]}:{};
    let intent,programming;
    for(let attempt=0;attempt<4;attempt++){
        intent={inventoryFingerprint:inventory.inventoryFingerprint,choices:choices.map(c=>({...c,...drafts}))};
        programming=await transfer.readProgramming(intent);
        if(programming.status!=='initial_transfer_programming_review')return refused(programming.reason??'TRANSFER_PROGRAMMING_UNRESOLVED');
        if(programming.unresolvedSources===0)break;
        // A saved pair first gets the usual transition, then runs as a
        // sequential pair. An inactive source that still cannot carry over
        // is kept in the archive.
        let changed=false;
        choices=choices.map((c,i)=>{
            const s=inventory.sources[i],r=programming.sources.find(x=>x.kind===s.kind&&(x.sourceId??x.id)===s.id);
            if(r?.status!=='source_unresolved')return c;
            if(c.disposition==='migrate_suffix'&&(r.pairIssue||r.detailReason==='LEGACY_PAIR_REVIEW_REQUIRED')){
                if(c.pairTransitionSeconds===undefined){changed=true;return {...c,pairTransitionSeconds:15};}
                if(c.pairMigrationMode===undefined){changed=true;return {...c,pairMigrationMode:'reviewed_sequential'};}
            }
            const archived=fallbackArchive(s);
            if(archived&&archived.disposition!==c.disposition){changed=true;return archived;}
            return c;
        });
        if(!changed)return refused('SOURCE_PROGRAMMING_UNRESOLVED',programming.sources.filter(s=>s.status==='source_unresolved')
            .map(s=>{const id=s.sourceId??s.id,src=inventory.sources.find(x=>x.kind===s.kind&&x.id===id),
                choice=choices.find(c=>c.kind===s.kind&&c.sourceId===id);
                return {kind:s.kind,sourceId:id,name:src?.name??null,reason:s.reason,detail:s.detailReason??null,
                    active:!!src&&!fallbackArchive(src),disposition:choice?.disposition??null,
                    ...(s.pairIssue?{week:s.pairIssue.week??null,day:s.pairIssue.day??null}:{}),
                    ...(s.contextIssue?{week:s.contextIssue.week,row:s.contextIssue}:{})};}));
    }
    if(programming.unresolvedSources!==0)return refused('SOURCE_PROGRAMMING_UNRESOLVED');
    const sourceCalendars=programming.sources.filter(s=>s.status==='suffix_reviewed').map(s=>({kind:s.kind,sourceId:s.sourceId??s.id,mode:'flexible'}));
    if(!sourceCalendars.length)return refused('NO_TRAINING_PLAN_TO_ACTIVATE');
    const calendarRequest={...intent,programmingFingerprint:programming.reviewFingerprint,today,sourceCalendars};
    const continuity=await transfer.readContinuity(calendarRequest);
    if(continuity.status!=='initial_transfer_continuity_review')return refused(continuity.reason??'TRANSFER_CONTINUITY_UNRESOLVED');
    const continuityRequest={...calendarRequest,continuityFingerprint:continuity.reviewFingerprint};
    const settingsReview=await transfer.readSettings(continuityRequest);
    if(settingsReview.status!=='initial_transfer_settings_review')return refused(settingsReview.reason??'TRANSFER_SETTINGS_UNRESOLVED');
    const settings=automaticTransferSettings(settingsReview);
    if(settings.status!=='automatic_transfer_settings')return settings;
    const request={...continuityRequest,settingsFingerprint:settingsReview.reviewFingerprint,operationId,settings:settings.settings};
    const assembly=await transfer.reviewAssembly(request);
    if(assembly.status!=='initial_transfer_assembly_review')return refused(assembly.reason??'TRANSFER_ASSEMBLY_UNRESOLVED',assembly.detail);
    if(!assembly.activationSummary)return refused('TRANSFER_NEXT_WORKOUT_UNRESOLVED');
    const saved=await transfer.saveAssembly({request,review:assembly,approval:{accepted:true,fingerprint:assembly.approvalFingerprint},
        activate:{accepted:true,summary:assembly.activationSummary}});
    if(saved.status==='initial_transfer_activated'||saved.reloadRequired)
        return {status:'automatic_upgrade_activated',reloadRequired:true,planCount:assembly.proposal.planCount,
            archived:intent.choices.filter(c=>c.disposition.startsWith('archive_')).length};
    return refused(saved.activationDeferredReason??saved.reason??'TRANSFER_ACTIVATION_UNRESOLVED');
}

// A transfer saved earlier but never activated: activate it when it still
// matches the original data exactly.
export async function activateSavedTransfer(transfer,{today=localDate()}={}){
    const saved=transfer.savedTransfer;
    if(saved?.status!=='saved_initial_transfer_review'||!saved.proposal?.sourceMatches)return refused('SAVED_TRANSFER_NEEDS_MANUAL_REVIEW');
    const request={savedReviewFingerprint:saved.reviewFingerprint,today};
    const review=await transfer.reviewActivation(request);
    if(review.status!=='initial_transfer_activation_review')return refused(review.reason??'SAVED_TRANSFER_ACTIVATION_UNRESOLVED');
    const done=await transfer.activateReviewed({request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
    if(done.status==='initial_transfer_activated'||done.reloadRequired)return {status:'automatic_upgrade_activated',reloadRequired:true};
    return refused(done.reason??'SAVED_TRANSFER_ACTIVATION_UNRESOLVED');
}

// Startup entry. Returns automatic_upgrade_activated (reload to open the new
// engine) or a refusal (continue on the original engine).
export async function runAutomaticEngineUpgrade({storage=globalThis.localStorage,indexedDB=globalThis.indexedDB,
    locks=globalThis.navigator?.locks,openExclusiveTransferReview,baseCatalog}={}){
    if(await automaticUpgradeAttempted(storage))
        return refused('AUTOMATIC_UPGRADE_ALREADY_ATTEMPTED',rememberedUpgradeRefusal(storage));
    let transfer,result;
    try{
        transfer=await openExclusiveTransferReview({storage,indexedDB,locks,baseCatalog});
        if(transfer.status!=='exclusive_transfer_review_ready')return refused(transfer.reason??'TRANSFER_REVIEW_UNAVAILABLE');
        result=transfer.savedTransfer?await activateSavedTransfer(transfer):await runAutomaticTransfer(transfer);
    }catch(error){result=refused(error?.code??error?.message??'AUTOMATIC_UPGRADE_FAILED');}
    finally{await transfer?.close?.();}
    // A busy lease or an unfinished workout is worth retrying next start;
    // a refusal on the data itself is not, until that data changes.
    if(result.status!=='automatic_upgrade_activated'&&!['APP_STORAGE_BUSY','ACTIVE_LEGACY_WORKOUT_REQUIRES_RESOLUTION',
        'TRANSFER_REVIEW_UNAVAILABLE'].includes(result.reason))await rememberAttempt(storage,result.reason,result.detail);
    return result;
}

// Plain lines for a person: which saved plan stopped the upgrade and why.
const words=r=>String(r??'').toLowerCase().replace(/_/g,' ');
export function describeAutomaticRefusal(result){
    const d=result?.detail,list=Array.isArray(d)?d:Array.isArray(d?.detail)?d.detail:[];
    const reason=Array.isArray(d)?result.reason:d?.reason??result?.reason;
    if(!list.length)return [words(reason)];
    // Settings-stage blockers are bare codes, not saved plans.
    if(list.every(x=>typeof x==='string'))return list.map(x=>BLOCKER_WORDS[x]??words(x));
    return list.map(x=>(x.name??(x.kind==='cycle'?'A saved cycle':'A saved program'))+': '+
        (x.issues?.length?x.issues.map(words).join(', '):x.row?rowWords(x.row):words(x.reason)+(x.detail?' ('+words(x.detail)+')':'')+
            (x.week?' in week '+x.week:'')));
}
const BLOCKER_WORDS={
    LEGACY_PROFILE_SOURCE_REPAIR_REQUIRED:'Profile: a saved bodyweight or measurement entry has a date or unit the new engine can\'t read',
    LEGACY_PROFILE_DISPLAY_UNIT_SOURCE_REPAIR_REQUIRED:'Profile: your saved bodyweight has a unit the new engine can\'t read',
    LEGACY_RACK_SOURCE_REPAIR_REQUIRED:'Gym: a saved weight list (for example dumbbell sizes) is empty or has a unit the new engine can\'t read'
};
// The saved row that could not carry over, e.g. "deadlift in week 5 is saved
// as 2–4 reps; the new engine's range for it is 4–6".
function rowWords(r){
    const lift=r.exerciseName??words(r.exerciseId??'a lift'),where=r.week?' in week '+r.week:'';
    const span=a=>a[0]===a[1]?String(a[0]):a[0]+'–'+a[1];
    if((r.cause==='reps_above_catalog'||r.cause==='reps_below_catalog')&&r.savedReps&&r.catalogReps)
        return lift+where+' is saved as '+span(r.savedReps)+' reps; the new engine\'s range for it is '+span(r.catalogReps);
    if(r.cause==='bodyweight_method')return lift+where+' is a bodyweight lift saved with '+words(r.method)+' progression';
    return lift+where+' has a saved '+words(r.method??'progression')+' setup the new engine can\'t represent';
}
