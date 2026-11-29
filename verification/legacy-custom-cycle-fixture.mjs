// Synthetic mixed-epoch legacy custom cycle. Only structural characteristics
// are retained from the reported defect; all exercises, dates, loads, IDs and
// generated forecasts below are test data, never copied athlete records.
import assert from 'node:assert/strict';
import {EXERCISES,generateNextProgramForShell,generateNextCycleForShell,getNextShellCell,nextSessionCursor} from '../modules/engine-api.js';
import {config,ids,completedHistory} from './m265-generation-fixture.mjs';

export function legacyCustomCycleFixture(){
    const phase='hypertrophy_accumulation',seed=265265;
    const cfg={...config,name:'Synthetic mixed-epoch cycle',split:'ulppl',days:5,weeks:10,session:'s120',
        noSupersets:true,cyclePeriodization:true,endless:false};
    const candidate=generateNextProgramForShell({config:cfg,migrationPhase:phase,legacyExercises:EXERCISES,seed,makeId:ids('synthetic-candidate')}).program;
    const generated=generateNextCycleForShell({config:cfg,templateId:'custom',
        blocks:[{phase,weeks:6},{phase:'strength_accumulation',weeks:4},{phase:'peak',weeks:2}],
        adaptBetweenBlocks:true,adaptTrainingSplit:false,legacyExercises:EXERCISES,seed,makeId:ids('synthetic-owner')});
    const labels=['Upper','Lower','Push','Pull','Legs'];
    const map=new Map(candidate.days.map((d,i)=>[d.id,'synthetic-day-'+i]));
    assert.equal(map.size,5);
    const source={id:'synthetic-legacy-block',name:'Synthetic legacy custom block',engineV:4,custom:true,
        seed:candidate.seed,config:{...structuredClone(candidate.config),split:'custom',days:1},
        weeks:10,days:candidate.days.map((d,i)=>({id:map.get(d.id),label:labels[i],type:'custom',
            primaryIndex:d.primaryIndex,exercises:[...d.exercises]})),
        schedule:Object.fromEntries(Object.entries(candidate.schedule).map(([weekday,id])=>[weekday,map.get(id)])),
        overrides:{},progStyle:{},progStyleLifter:{},exLoadInc:{},slotBias:{},autoBias:{},nextWeekPrescriptions:{},
        cycleId:generated.cycle.id,cycleIndex:0,blockLabel:'Hypertrophy',blockNote:'Original synthetic custom block'};
    const keys=[];
    for(const day of candidate.days)for(let slot=0;slot<day.exercises.length;slot++){
        const key=map.get(day.id)+':'+slot,meta=candidate.overrides[day.id+':'+slot];
        const cells=Array.from({length:10},(_,i)=>getNextShellCell(candidate,day,slot,i+1));
        const c=cells[0],id=day.exercises[slot];
        source.overrides[key]={legacyExerciseId:meta.legacyExerciseId,nextExerciseId:meta.nextExerciseId,
            sets:cells.map(c=>c.sets),reps:c.reps,rir:c.rir,rest:c.rest,techOverride:null,progressionStyle:c.progressionStyle,
            prescriptionOwners:{sets:'engine',reps:'engine',rir:'engine',rest:'engine',tech:'engine',progressionStyle:'engine'}};
        keys.push({key,id,cells});
        if(Object.keys(source.progStyle).length<5&&!Object.hasOwn(source.progStyle,id)&&c.progressionStyle!=='auto'){
            source.progStyle[id]=c.progressionStyle;source.progStyleLifter[id]=true;
            source.exLoadInc[id]={v:5,unit:'lb'};
        }
    }
    // Preserve one truly manual set bias and one automatic adjustment.
    const adjustable=keys.filter(({cells})=>cells.every(c=>c.sets>=2&&c.sets<=5));
    assert.ok(adjustable.length>=2);
    const manual=adjustable[0],automatic=adjustable[1];
    for(const [entry,store] of [[manual,source.slotBias],[automatic,source.autoBias]]){
        store[entry.key]=1;
        source.overrides[entry.key].sets=entry.cells.map(c=>c.sets-1);
    }
    source.overrides[manual.key].prescriptionOwners.sets='user';
    source.overrides[manual.key].prescriptionOwners.rest='user';
    // Three added-exercise metadata records from a later save epoch.
    for(const entry of keys.filter(k=>k.key!==manual.key&&k.key!==automatic.key).slice(0,3)){
        source.overrides[entry.key].added=true;
        source.nextWeekPrescriptions[entry.key]=Object.fromEntries(entry.cells.map((c,i)=>[i+1,
            Object.fromEntries(['sets','reps','rir','rest','role','progressionStyle','tech'].map(f=>[f,c[f]??null]))]));
    }
    const history=completedHistory(candidate).slice(0,41).map((h,i)=>{
        const row={...h,id:'synthetic-measurement-'+i,programId:source.id,dayId:map.get(h.dayId)};
        delete row.issuedRoster;
        for(const perf of Object.values(row.perf))delete perf.prescription;
        if(i<6){
            const retired=EXERCISES.find(ex=>!Object.hasOwn(row.perf,ex.id));
            row.perf[retired.id]={sets:[{w:35,r:8,done:true,rir:2,rirReported:true}]};
        }
        return row;
    }).reverse();
    const owner=structuredClone(generated.cycle);
    owner.done=false;owner.activeBlock=0;
    owner.blockIds[0]=source.id;
    owner.blockMeta[0]={...owner.blockMeta[0],id:source.id,phase,weeks:6,preview:false,legacyCurrent:true};
    owner.nextEngineCycle.legacyFirstBlock=true;
    owner.nextEngineCycle.legacyFirstBlockId=source.id;
    const future=generated.blocks.slice(1).map(p=>({...p,programmingRefresh:{targetVersion:'0.0.1',firstWeek:1,scope:'remaining'}}));
    assert.equal(nextSessionCursor(source,history).weekIndex,9);
    assert.equal(history.length,41);
    return {source,owner,future,history,candidate,manual,automatic};
}
