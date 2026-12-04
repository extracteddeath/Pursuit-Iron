import { createMusclePrescriptions, strengthContinuityDose } from './prescription.js';
import { PUBLIC_MEV_REGIONS, PUBLIC_REGION_MUSCLE, publicRegionMinimum, publicMevInternalSafetyCeiling, strengthRegionalCarryoverTarget } from './public-mev.js';
import { createTrainingSetEvents } from './events.js';
import { deriveMuscleLedger } from './ledgers.js';
import { requestedSoftMinimumForDay } from './capacity-policy.js';

const LABELS = { upper_back: 'Upper back', lats: 'Lats', side_delts: 'Side delts', rear_delts: 'Rear delts', core: 'Core' };
const label = id => LABELS[id] || id.charAt(0).toUpperCase() + id.slice(1).replaceAll('_', ' ');

export function strengthEntryMinimumSets(previousSets, request = null) {
    if (!Number.isFinite(previousSets) || previousSets < 16) return 0;
    if (previousSets >= 130 && request?.schedule?.days?.length >= 5 &&
        request.schedule.days.every(day => day.maxMinutes >= 60) &&
        request.preferences?.volumeApproach !== 'minimalist' &&
        (request.preferences?.responseCapacityScale ?? 1) >= .9)
        return Math.ceil(previousSets * (request.schedule.days.every(day => day.maxMinutes >= 90) ? .60 : .55));
    // Monotone envelope of the prior thresholds. This is a review floor,
    // not authority to add nonproductive sets or override recovery/time caps.
    return previousSets < 68 ? Math.ceil(previousSets * .7)
        : Math.max(Math.ceil(67 * .7), Math.ceil(previousSets * .5));
}

export function createRegionalDoseTargets(request, phase, prescriptions = createMusclePrescriptions(request,phase)) {
    return PUBLIC_MEV_REGIONS.map(region => {
        const p = prescriptions.find(p => p.muscle === PUBLIC_REGION_MUSCLE[region]);
        const splitBack = p.muscle === 'back' ? .5 : 1;
        const mev = publicRegionMinimum(request, phase, region, p);
        const mav = Math.max(mev, p.preferred * splitBack);
        const mrv = Math.max(mav, publicMevInternalSafetyCeiling(request, phase, p.muscle, p.upper) * 1.2);
        return { part: region === 'core' ? 'abs' : region, region, muscle: p.muscle, label: label(region), mev, mav, mrv, priority: p.priority };
    });
}


// A single planning contract for the actual predecessor exit, never observed
// history. The hard floor is distinct from soft targets; neither authorizes
// changing manual prescriptions or exceeding time, recovery or equipment.
// Pure, request-local; inputs are normalized and already reviewed.
export function createStrengthConstructionContract(request,prior,baseRequest=null){
    if(!prior||prior.missing||!Array.isArray(prior.sessions)||!prior.regions)return null;
    const previousSets=prior.sessions.reduce((n,s)=>n+s.exercises.reduce((m,e)=>m+e.sets,0),0);
    const floor=strengthEntryMinimumSets(previousSets,request);
    const largeCarryover=floor>strengthEntryMinimumSets(previousSets);
    const carryoverTarget=request.preferences.volumeApproach!=='minimalist'&&
        (request.preferences.responseCapacityScale??1)>=.9
        ?Math.max(floor,Math.ceil(previousSets*.7)):floor;
    const basePrescriptions=createMusclePrescriptions(request,'strength_accumulation');
    const targets=createRegionalDoseTargets(request,'strength_accumulation',basePrescriptions);
    const priorMuscleLedger=prior.muscleLedger??deriveMuscleLedger(createTrainingSetEvents(prior.sessions,request.customExercises));
    const prescriptions=basePrescriptions.map(p=>({...p,
        ...strengthContinuityDose(p,priorMuscleLedger[p.muscle],request.preferences)}));
    const continuityRegionTargets=Object.fromEntries(targets.map(t=>{
        const p=prescriptions.find(p=>p.muscle===t.muscle);
        const ordinary=strengthRegionalCarryoverTarget(t.region,prior.regions[t.region],p,t.priority);
        const established=largeCarryover&&t.muscle==='back'&&p.priority!=='maintenance'&&
            (request.preferences.athleteResponse?.muscles?.back?.doseScale??1)>=1
            ?Math.min((prior.regions[t.region]??0)*.5,p.upper*.5):0;
        return [t.region,Math.max(ordinary,established)];
    }));
    const regionTargets=Object.fromEntries(targets.map(t=>{
        const p=prescriptions.find(p=>p.muscle===t.muscle);
        return [t.region,Math.max(t.mav,continuityRegionTargets[t.region],
            Math.min((prior.regions[t.region]??0)*.65,(p?.target??0)*(t.muscle==='back'?.5:1)))];
    }));
    const softMinutes=Object.fromEntries(request.schedule.days.map(d=>[d.day,requestedSoftMinimumForDay(request,baseRequest,d.day)]));
    return {previousSets,floor,largeCarryover,carryoverTarget,targets,priorMuscleLedger,prescriptions,
        continuityRegionTargets,regionTargets,softMinutes};
}
