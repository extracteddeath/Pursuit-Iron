import { normalizeRequest } from '../modules/next-engine/prescription.js';
import { auditProgram } from '../modules/next-engine/arbiter.js';
import { EXERCISES, EX_BY_ID, getNextShellCell, snapshotNextShellPrescription, nextExerciseIdForShellExercise, captureShellVolumeSnapshot } from '../modules/engine-api.js';

export const equipment = ['barbell','rack','bench','dumbbell','cable','machine','smith','pullup','dip','legpress','hacksquat','legext','legcurl','calfmachine'];
export const config = { name: 'Worker integration', unit: 'lb', goal: 'both', experience: 'intermediate', split: 'upper_lower', days: 4,
    session: 's90', weeks: 6, progression: 'auto', deload: false, equipment, focus: {}, reduce: [], barbellCap: 3, noBodyweight: false, noSupersets: false };
export const generationInput = () => ({ config, banned: [], legacyExercises: EXERCISES, seed: 265265 });
export const ids = prefix => { let n = 0; return () => ++n === 1 ? prefix : `${prefix}-${n}`; };

export function completedHistory(program) {
    const history = [], start = Date.now() - 50 * 86400000;
    for (let week = 1; week <= program.config.weeks; week++) for (const day of program.days) {
        const perf = Object.fromEntries(day.exercises.map((id, slot) => {
            const cell = getNextShellCell(program, day, slot, week);
            const reps = Math.max(...String(cell.reps).match(/\d+/g).map(Number));
            const rir = Math.min(10, Math.min(...String(cell.rir).match(/\d+/g).map(Number)) + 1);
            return [id, { weight: 100 + week * 5, reps, prescription: snapshotNextShellPrescription(program, day, slot, EX_BY_ID[id], week),
                sets: Array.from({ length: cell.sets }, () => ({ w: 100 + week * 5, r: reps, rir, rirReported: true, done: true })) }];
        }));
        history.push({ id: `completed-${program.id}-${history.length}`, programId: program.id, dayId: day.id, weekIndex: week,
            date: start + history.length * 86400000, updatedAt: start + history.length * 86400000, unit: 'lb', perf });
    }
    return history;
}

// Reusable audited historical roster edit for source and real browser refresh tests.
export function auditedAccessoryEdit(program){
const request=normalizeRequest(program.nextEngine.request);
let editedSource,changedDay,changedSlot,oldId,newId;
outer:for(const day of program.days)for(let slot=0;slot<day.exercises.length;slot++){
    const key=day.id+':'+slot,cell=getNextShellCell(program,day,slot,1),prior=EX_BY_ID[day.exercises[slot]];
    if(!prior||!['hypertrophy_isolation','hypertrophy_compound'].includes(cell.role)||
        program.ss?.[key]||program.ss?.[day.id+':'+(slot-1)]||cell.tech)continue;
    for(const alt of EXERCISES.filter(e=>e.part===prior.part&&e.type===prior.type&&!day.exercises.includes(e.id)).slice(0,25)){
        const canonical=nextExerciseIdForShellExercise(alt);
        if(!canonical||canonical===program.overrides[key]?.nextExerciseId)continue;
        const proposal=structuredClone(program),pd=proposal.days.find(d=>d.id===day.id);
        pd.exercises[slot]=alt.id;
        proposal.overrides[key]={...proposal.overrides[key],legacyExerciseId:alt.id,nextExerciseId:canonical};
        let valid=true;
        for(let week=1;week<=proposal.config.weeks;week++){
            const snap=captureShellVolumeSnapshot(proposal,week,EXERCISES);
            if(!snap||snap.missing||auditProgram({...proposal.nextEngine.program,sessions:snap.sessions,
                events:snap.events,muscleLedger:snap.muscleLedger},request).result!=='pass'){valid=false;break;}
        }
        if(valid){editedSource=proposal;changedDay=pd;changedSlot=slot;oldId=alt.id;newId=prior.id;break outer;}
    }
}
if(!editedSource)throw new Error('Fixture requires an independently audited historical accessory edit');

return {editedSource,changedDay,changedSlot,oldId,newId};
}
