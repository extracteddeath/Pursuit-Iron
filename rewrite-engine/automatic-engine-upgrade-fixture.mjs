// A saved original-engine library for the automatic upgrade checks: an
// active ULPPL cycle, an older visible program and a hidden quick workout.
import {generateNextCycleForShell,generateNextProgramForShell,EXERCISES,STORE_VERSION} from '../modules/engine-api.js';
import {config,ids,completedHistory} from '../verification/m265-generation-fixture.mjs';

const gym=id=>({id,name:id,equipment:[...config.equipment],limitUnit:'lb',limits:{},inventory:{dumbbell:[5,10,15,20,25,30,35,40,45,50,60,70,80,90,100]},
    barWeights:{unit:'lb',barbell:45,smith:25},platePairs:{lb:{'2.5':2,'5':2,'10':2,'25':2,'45':4}},machineVariants:{}});

export function automaticUpgradeLibrary(){
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:8114,templateId:'custom',
        blocks:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3}],
        config:{...config,split:'ulppl',days:5,session:'s90',noSupersets:true,noBodyweight:true,deload:false,progressionStyle:'double'},
        adaptBetweenBlocks:false,adaptTrainingSplit:false,makeId:ids('auto-active')});
    const active={...built.cycle,name:'Active ULPPL',done:false,activeBlock:0};
    const first=built.blocks[0];
    const history=completedHistory(first).filter(r=>r.weekIndex<2);
    history.forEach((r,i)=>{r.date=Date.UTC(2026,10,2)+i*86400000;r.updatedAt=r.date;});
    // An inactive ordinary program the athlete still sees in the library.
    const other=generateNextProgramForShell({config:{...config,name:'Older upper/lower'},legacyExercises:EXERCISES,seed:8115,makeId:()=>'auto-other'}).program;
    // A saved quick workout: the library hides it, and the old engine wrote it.
    const quick={...structuredClone(other),id:'auto-quick',name:'Hotel arm pump',quick:true,artifactType:'freestyle',engineSource:'legacy',createdAt:5};
    delete quick.nextEngine;
    const blob={v:STORE_VERSION,savedAt:1000,saved:[...built.blocks,other,quick],cycles:[active],history,custom:[],drafts:{},
        pinnedId:first.id,unit:'lb',warmupCard:false,gyms:[gym('home')],activeGymId:'home'};
    return {blob,active,quick,other};
}
