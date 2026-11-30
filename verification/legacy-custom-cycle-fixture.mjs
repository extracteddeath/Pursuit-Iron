// Synthetic mixed-epoch legacy custom cycle. Only structural characteristics
// are retained from the reported defect; all exercises, dates, loads, IDs and
// generated forecasts below are test data, never copied athlete records.
import assert from 'node:assert/strict';
import {EXERCISES,EX_BY_ID,nextExerciseIdForShellExercise,generateNextProgramForShell,generateNextCycleForShell,getNextShellCell,nextSessionCursor} from '../modules/engine-api.js';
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

// Independent defective-layout fixture: legacy scalar/bias prescriptions,
// actual 60–90 minute tier, absent weekday map, stale block metadata, and
// the reported classes of overlap. All identifiers, history and loads are
// manufactured. The public exercise names are selected to exercise the
// specific coach guardrails, not to certify a clean generated shell.
export function defectiveLegacyCycleFixture({sekufitShape=false}={}){
    const phase='hypertrophy_accumulation',seed=265265;
    const cfg={...config,name:'Synthetic defective custom cycle',experience:'intermediate',
        goal:'both',split:'ulppl',days:5,weeks:10,session:'s90',deload:true,
        autoVolume:true,cyclePeriodization:true,endless:false,barbellCap:null,
        equipment:[...new Set([...config.equipment,'ezbar','pecdeck','machinerow','abduction',
            'reversehyper','ghd','preacher','machinepress','machineshoulder','machinelatraise',
            'machinecurl','machineext','beltsquat','hipthrustmachine','machinecrunch','machineshrug',
            'machinepullover','adduction','trapbar','safetybar','landmine','inclinebench','declinebench'])]};
    delete cfg.noSupersets;
    const candidate=generateNextProgramForShell({config:cfg,migrationPhase:phase,
        legacyExercises:EXERCISES,seed,makeId:ids('defect-candidate')}).program;
    const generated=generateNextCycleForShell({config:{...cfg,deload:false},templateId:'custom',
        blocks:sekufitShape?[{phase,weeks:6},{phase:'strength_accumulation',weeks:5,split:'pplul',days:5},{phase:'peak',weeks:3,split:'full_body'}]:
            [{phase,weeks:6},{phase:'strength_accumulation',weeks:4},{phase:'peak',weeks:2}],
        adaptBetweenBlocks:true,adaptTrainingSplit:false,legacyExercises:EXERCISES,seed,makeId:ids('defect-owner')});
    // Deliberately put an isolation curl before a compound row; keep two
    // lateral-raise variants on the same day and two brachialis-biased curls
    // on another. Do not derive the layout from the current generator.
    const roster=[
        ['Upper',['low-inc-bb-bench','wide-pulldown','cable-lat-raise','inc-curl','chest-row','oh-cable-ext','seated-db-lat-raise','smith-shrug']],
        ['Lower',['deadlift','hack-squat','seated-curl','seated-calf','hip-abduction','cable-woodchop','wrist-curl']],
        ['Push',['bb-bench','machine-shoulder','lat-raise','machine-press','cable-fly','oh-cable-ext','neck-extension']],
        ['Pull',['bb-row','lat-pulldown','face-pull','ez-cable-curl','hammer','rear-fly','machine-crunch','bb-shrug','reverse-curl']],
        ['Legs',['back-squat','seated-curl','walking-lunge','leg-ext','seated-calf','lying-db-ext','machine-hip-thrust','reverse-wrist-curl']]
    ];
    const days=roster.map(([label,exercises],i)=>({id:'defective-day-'+i,label,type:'custom',primaryIndex:0,exercises}));
    assert.ok(days.flatMap(d=>d.exercises).every(id=>EX_BY_ID[id]));
    const source={id:'synthetic-defective-block',name:'Synthetic defective block',
        createdAt:1700000000000,updatedAt:1700000001000,seed:candidate.seed,engineV:4,custom:true,
        config:{...structuredClone(candidate.config),split:'custom',days:1},weeks:10,days,
        overrides:{},progStyle:{'seated-curl':'dynamic','leg-ext':'dynamic','oh-cable-ext':'dynamic',
            'ez-cable-curl':'dynamic','machine-hip-thrust':'double'},
        progStyleLifter:{},exLoadInc:{},slotBias:{},autoBias:{},nextWeekPrescriptions:{},
        cycleId:generated.cycle.id,cycleIndex:0,blockLabel:'Hypertrophy'};
    for(const id of Object.keys(source.progStyle)){source.progStyleLifter[id]=true;source.exLoadInc[id]={v:5,unit:'lb'};}
    const key=(day,slot)=>days[day].id+':'+slot;
    source.slotBias={[key(1,4)]:1,[key(1,3)]:2,[key(4,4)]:2,[key(2,6)]:1};
    source.autoBias=Object.fromEntries([[0,1],[0,3],[0,4],[0,5],[0,6],[1,0],[1,2],[1,3],[1,4],[1,6],
        [2,3],[2,4],[2,5],[2,6],[3,1],[3,3],[3,5],[3,6],[4,1],[4,3],[4,4],[4,5]]
        .map(([d,s])=>[key(d,s),d===0&&s===3?2:1]));
    for(const [di,slot] of [[0,7],[4,7],[3,8]]){
        const id=days[di].exercises[slot],k=key(di,slot),canonical=nextExerciseIdForShellExercise(EX_BY_ID[id]);
        assert.ok(canonical);
        source.overrides[k]={added:true,nextEngine:true,legacyExerciseId:id,nextExerciseId:canonical,
            ...(di===3?{sets:3,prescriptionOwners:{sets:'user'}}:{})};
        source.nextWeekPrescriptions[k]=Object.fromEntries(Array.from({length:10},(_,i)=>[i+1,
            {sets:3,reps:[12,20],rir:[2,2],rest:90,role:'hypertrophy_isolation',progressionStyle:'auto',tech:null}]));
    }
    const history=[];
    for(let w=1;w<=9;w++)for(const day of days.slice(0,w===9?1:days.length)){
        const index=history.length;
        history.push({id:'defect-history-'+index,programId:source.id,dayId:day.id,dayLabel:day.label,weekIndex:w,
            date:1700000100000+index*86400000,unit:'lb',
            perf:Object.fromEntries(day.exercises.map(id=>[id,{sets:[{w:55,r:9,done:true,rir:2,rirReported:true}]}]))});
    }
    history.reverse();
    const owner=structuredClone(generated.cycle);
    owner.done=false;owner.activeBlock=0;owner.blockIds[0]=source.id;
    owner.blockMeta[0]={...owner.blockMeta[0],id:source.id,phase,weeks:6,preview:false,legacyCurrent:true};
    owner.nextEngineCycle.legacyFirstBlock=true;
    owner.nextEngineCycle.legacyFirstBlockId=source.id;
    // The saved athlete chose adaptive topology, not explicit per-phase
    // overrides. Manufacture the old realized split via explicit generation
    // above, then model the saved adaptive roadmap and old version here.
    if(sekufitShape){
        owner.templateId='powerbuilding';
        owner.adaptTrainingSplit=true;
        owner.nextEngineCycle.templateId='powerbuilding';
        owner.nextEngineCycle.adaptTrainingSplit=true;
        owner.nextEngineCycle.plannedBlocks=owner.nextEngineCycle.plannedBlocks.map(({split,days,...spec})=>spec);
    }
    const future=generated.blocks.slice(1).map(p=>({...p,...(sekufitShape?{engineSourceVersion:'0.65.10'}:{}),programmingRefresh:{targetVersion:'0.0.1',firstWeek:1,scope:'remaining'}}));
    assert.equal(history.length,41);assert.equal(nextSessionCursor(source,history).weekIndex,9);
    return {source,owner,future,history,candidate};
}

// An unstarted generated cycle matching the reported older-version shape:
// advanced five-day hybrid, focused chest, one barbell movement per day,
// no supersets and 6/5/3 weeks. Manufacture the old calendar rather than
// copying a user's program. The live generator still owns every candidate.
export function rotatedGeneratedCycleFixture(){
    const cfg={...config,name:'Synthetic older generated cycle',experience:'advanced',
        goal:'both',split:'ulppl',days:5,weeks:6,session:'s90',barbellCap:1,
        noSupersets:true,deload:false,focus:{chest:1},focusList:['chest'],
        equipment:['barbell','dumbbell','bench','cable','machine','smith','legpress',
            'hacksquat','legext','legcurl','pecdeck','machinerow','calfmachine',
            'abduction','reversehyper','machinepress','machineshoulder','machineext',
            'hipthrustmachine','machinecrunch','adduction','inclinebench','declinebench']};
    const built=generateNextCycleForShell({config:cfg,templateId:'powerbuilding',
        adaptBetweenBlocks:true,adaptTrainingSplit:true,legacyExercises:EXERCISES,
        seed:265265,makeId:ids('rotated-cycle')});
    const active=structuredClone(built.blocks[0]);
    const sessions=active.nextEngine.program.sessions;
    const weekdays=sessions.map(s=>s.day),idMap=new Map();
    const js=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
    for(let i=0;i<active.days.length;i++){
        const day=active.days[i];
        sessions[i].day=weekdays[(i+1)%weekdays.length];
        const replacement='next-'+(i+1)+'-'+sessions[i].day;
        idMap.set(day.id,replacement);day.id=replacement;
    }
    active.schedule=Object.fromEntries(sessions.map((s,i)=>[js.indexOf(s.day),active.days[i].id]));
    active.scheduleBase=structuredClone(active.schedule);
    active.weekPlan=Array.from({length:7},(_,i)=>active.days.findIndex(d=>d.id===active.schedule[i])).map(i=>i<0?null:i);
    for(const field of ['overrides','nextWeekPrescriptions','ss']){
        active[field]=Object.fromEntries(Object.entries(active[field]??{}).map(([key,value])=>{
            const old=[...idMap.keys()].find(id=>key.startsWith(id+':'));
            return [old?idMap.get(old)+key.slice(old.length):key,value];
        }));
    }
    assert.notDeepEqual(active.schedule,built.blocks[0].schedule);
    active.engineSourceVersion='0.65.8';
    const programs=[active,...built.blocks.slice(1)];
    assert.deepEqual(programs.map(p=>p.weeks),[6,5,3]);
    return {source:active,owner:built.cycle,programs,history:[]};
}

// Regression for a previously saved contracted forecast. Model the reported
// two-exercise day by truncating the unissued executable roster and its slot
// cells, without inventing athlete records or asserting the old audit is valid.
export function contractedForecastFixture(fixture){
    const out=structuredClone(fixture);
    const forecasts=out.future??out.programs.slice(1);
    for(const forecast of forecasts){
        const phase=forecast.nextEngine.program.phase;
        if(!['strength_accumulation','peak'].includes(phase))continue;
        const day=forecast.days.find(d=>/push/i.test(d.label)&&d.exercises.length>=4)
            ??forecast.days.find(d=>d.exercises.length>=4);
        if(!day)continue;
        const before=day.exercises.length;
        assert.ok(day.primaryIndex<2,'The fixture must preserve the primary slot');
        day.exercises=day.exercises.slice(0,2);
        for(const field of ['overrides','nextWeekPrescriptions','ss','pairs','rounds','slotBias','autoBias','weekOff']){
            if(!forecast[field])continue;
            for(const key of Object.keys(forecast[field])){
                if(!key.startsWith(day.id+':'))continue;
                const slot=Number(key.slice(day.id.length+1).split(':')[0]);
                if(slot>=2||field==='ss'&&slot>=1)delete forecast[field][key];
            }
        }
        // Keep original base snapshot to reproduce a stale public forecast
        // after a prior optimization. Review reads the executable cells.
        forecast.programmingRefresh={targetVersion:forecast.engineSourceVersion,firstWeek:1,scope:'remaining'};
        assert.equal(day.exercises.length,2);
        assert.ok(before>day.exercises.length);
    }
    return out;
}
