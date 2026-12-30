// Start goes straight into the workout. Haiden, Dec 29: "On the Ai studio app,
// the start workout jumps into start, and the preview button pulls up the list
// that's swappable." A swap already made is part of the workout, so it needs no
// second look. When the engine needs an answer only the lifter has (a first
// top set, a weight after an injury, loads brought back after a lighter phase,
// a meet day that doesn't fit), startNow says which one, and the app asks only
// that (screens/start-ask.js).
//
//   {status:'started'}
//   {status:'ask',ask:'load'|'injury'|'waves'|'peak'|'swap',...}   swap: its equipment is out of use
//   {status:'page'}            needs the full page (a training max to set)
//   {status:'refused',reason}
import {calibrationRefusal,calibrationRequest,calibrationSlots} from './prep.mjs';
import {resolveLoadInventory} from '../../rewrite-engine/load-inventory.mjs';
import {todaySwappable} from '../../rewrite-engine/today-swap.mjs';

const wait=ms=>new Promise(r=>setTimeout(r,ms));
// Another command is running, or another screen's read made the review old.
const AGAIN=new Set(['TRAINING_COMMAND_PENDING','WORKOUT_START_REVIEW_INVALIDATED']);
const STALE=new Set([...AGAIN,'WORKOUT_START_REVIEW_REQUIRED','WORKOUT_START_REVIEW_EXPIRED']);
const READY=new Set(['training_ready','training_screen_ready']);
const PAGE=/PERCENTAGE|TRAINING_MAX|GYM_|MANUAL|EXACT_TARGETS/;

// The weights to pick from for a lift coming back after an injury: the ones
// the equipment has, at or below what was lifted while protecting it.
export function injuryChoice(r){
    if(r?.reason!=='LOAD_REVIEW_REQUIRED'||r.detail?.reviewed?.reason!=='NON_COMPARABLE_EXPOSURE_REVIEW_REQUIRED')return null;
    const a=r.detail.injuryReturnAvailability;if(a?.requiresAthleteSelection!==true)return null;
    const inv=resolveLoadInventory(a.inventory);
    return {slotId:r.detail.slotId,max:a.maximumReviewLoad,unit:a.inventory?.unit??'lb',
        opts:inv?.status==='inventory_ready'?inv.loads.map(x=>x/100).filter(x=>x<=a.maximumReviewLoad).sort((x,y)=>y-x).slice(0,5):[]};
}
// answers: loads and injury by slot, and the reviews the lifter has seen.
export async function startNow(session,{minutes=null,loads={},injury={},waves=false,peak=false}={}){
    let last=null;
    for(let attempt=0;attempt<3;attempt++){
        let r,s;
        for(let i=0;i<40;i++){
            s=await session.read();
            const inj=Object.entries(injury).map(([slotId,load])=>({slotId,load}));
            r=await session.reviewStart({workspaceRevision:s.workspaceRevision,maximumMinutes:minutes,
                calibrations:calibrationRequest(calibrationSlots(s,Object.keys(loads)),loads)??[],...(inj.length?{injuryReturnLoads:inj}:{})});
            if(!AGAIN.has(r?.reason))break;
            await wait(150);
        }
        const slot=calibrationRefusal(r);
        if(slot)return {status:'ask',ask:'load',lift:calibrationSlots(s,[slot])[0],unit:s.preferredUnit??'lb'};
        const back=injuryChoice(r);
        if(back)return {status:'ask',ask:'injury',screen:s,...back};
        const out=r?.reason==='GYM_BINDING_REVIEW_REQUIRED'&&r.detail?.review?.reason==='ACTIVE_EQUIPMENT_INSTANCE_REQUIRED'?r.detail.slotId:null;
        if(out)return todaySwappable(s).has(out)?{status:'ask',ask:'swap',lift:calibrationSlots(s,[out])[0]}:{status:'refused',reason:r.reason,review:r};
        if(r?.status!=='workout_start_review')
            return {status:PAGE.test(String(r?.reason))||PAGE.test(String(r?.detail?.reviewed?.reason))?'page':'refused',reason:r?.reason??r?.status??null,review:r};
        const w=r.waveRestorationReviews,p=r.request?.peakEvent,rd=r.request?.readiness;
        if(w?.length&&!waves)return {status:'ask',ask:'waves',screen:s,reviews:w};
        // A meet day the training fits has nothing to answer.
        if(p&&!peak&&(r.issuance?.peakEvent??p.review)?.conflicts?.length)return {status:'ask',ask:'peak',screen:s,review:r.issuance?.peakEvent??p.review};
        const a=await session.acceptStart({...(rd?.accepted===true?{readinessAccepted:true,readinessReview:rd.review}:{}),
            ...(w?.length?{waveRestorationAccepted:true,waveRestorationReviews:w}:{}),
            ...(r.injuryReturnReviews?.length?{injuryReturnAccepted:true,injuryReturnReviews:r.injuryReturnReviews}:{}),
            ...(p?{peakEventAccepted:true,peakEventReview:p.review}:{}),
            ...(r.request?.sessionSubstitution?{sessionSubstitutionAccepted:true,sessionSubstitutionReview:r.request.sessionSubstitution.review}:{})});
        if(READY.has(a?.status))return {status:'started',screen:a};
        last=a;if(!STALE.has(a?.reason))break;
    }
    return {status:'refused',reason:last?.reason??last?.status??null};
}
