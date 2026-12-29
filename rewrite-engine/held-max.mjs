// A block that didn't go to plan never ends a program. The rules for raising a
// max (training-max.mjs, supplemental-basis.mjs, texas-progression.mjs) want
// every set done as written. When they can't say yes (a set at another weight,
// a missed rep, a skipped day, a workout cut short, a long break), the lift
// carries its max into the next block instead: the same one, or a tenth less
// when the last block was too heavy.
import {percentageBasisHistory} from './percentage-recalibration.mjs';
import {loadHundredths,resolveLoadInventory} from './load-inventory.mjs';
import {estimateStrengthNumerator} from './strength-loading.mjs';

// What the athlete did can't be read as an earned step. Bad requests (a step
// too big, the wrong lift) are still refused.
const UNREAD=/^(EXACT_COMPLETED_PROTOCOL_REPLAY_REQUIRED|CLOCK_INTERRUPTED_PROTOCOL_REASSESSMENT_REQUIRED|SUCCESSFUL_PROTOCOL_EFFORT_REQUIRED|RELIABLE_PRODUCTIVE_PROTOCOL_EFFORT_REQUIRED|TRAINING_MAX_BASIS_CHANGED|STALE_OR_INCOMPATIBLE_TRAINING_MAX|LOGICAL_RENEWAL_EXACT_COMPARABLE_STOCK_REQUIRED|(WAVE|RAMP_VOLUME)_INVENTORY_CHANGED|SUPPLEMENTAL_EXACT_REPLAY_REQUIRED|SUPPLEMENTAL_BASIS_OR_INVENTORY_CHANGED|SUPPLEMENTAL_COMPLETE_COMPARABLE_WORK_REQUIRED|SUPPLEMENTAL_RELIABLE_MAIN_EFFORT_REQUIRED|SHARED_RECALIBRATED_BLOCK_RECOVERY_REQUIRED|TEXAS_EXACT_REPLAY_REQUIRED|TEXAS_SHARED_BASIS_OR_INVENTORY_CHANGED|TEXAS_COMPLETE_COMPARABLE_WORK_REQUIRED)$/;
const UNRESOLVED=/^(GZCLP_PROGRESSION|NSUNS_PROGRESSION|RAMP_VOLUME_PROGRESSION|WAVE_RENEWAL)_UNRESOLVED$/;
const REQUESTED=/INCREMENT|RESET|STOCK_STEP|ORDINAL|PRIMARY_PROTOCOL|COMPLETE_BLOCK/;
export const unreadBlock=review=>UNREAD.test(review?.reason??'')||UNRESOLVED.test(review?.reason??'')&&!REQUESTED.test(review.detail?.reason??'');

const LONG_BREAK=42*86400000;
/** {load (hundredths), evidence} to carry from the predecessor block, or null when it never had a max. */
export function heldMax({workspace,plan,request,predecessor,identities,inventory}){
    const bases=identities.map(id=>percentageBasisHistory(plan,predecessor,id).at(-1)?.basis);
    if(bases.some(b=>!b||b.unit!==request.unit||b.revision===request.revision))return null;
    const previous=Math.min(...bases.map(b=>loadHundredths(b.load)));
    const receipts=(workspace.coachingReceipts??[]).filter(r=>r.planId===plan.id&&r.percentageProtocol?.blockId===predecessor&&
        identities.some(id=>id.slotId===r.identity?.slotId&&id.exerciseId===r.identity.exerciseId));
    // Too heavy: reps missed with nothing left, two reps closer to failure than
    // written, pain, or a lighter weight that shows no more strength than that.
    const heavy=receipts.some(r=>(r.sets??[]).some(s=>{
        const t=r.percentageProtocol.rows?.[s.position-1];if(!t||s.status!=='performed')return false;
        if(s.pain||s.techniqueBreakdown)return true;
        const issued=s.issuedLoad??s.load,hard=s.reps<t.reps&&s.rir<=1||s.rir+2<=t.rir;
        if(s.load===issued)return hard;
        const n=estimateStrengthNumerator(s);
        return s.load<issued?n!==null&&n<loadHundredths(issued)*(30+t.reps+t.rir)&&s.rir<=t.rir:hard&&n!==null&&n<loadHundredths(issued)*(30+t.reps+t.rir);
    }));
    const latest=Math.max(0,...receipts.map(r=>r.completedAt)),away=latest>0&&request.asOf-latest>LONG_BREAK;
    let load=heavy||away?Math.floor(previous*0.9/50)*50:previous;
    // GZCLP lifts its working weight itself, so it has to be one the equipment can make.
    if(receipts.some(r=>r.percentageProtocol.scheme==='gzclp')){
        const stock=resolveLoadInventory(inventory);
        load=stock.status==='inventory_ready'?stock.loads.filter(n=>n<=load).at(-1)??stock.loads[0]:load;
    }
    if(!(load>0))return null;
    return {load,evidence:{reason:load<previous?'TRAINING_MAX_EASED_AFTER_BLOCK':'TRAINING_MAX_CARRIED_AFTER_BLOCK',
        predecessorBlockId:predecessor,previousBasis:structuredClone(bases[0]),previousLoad:previous/100}};
}
