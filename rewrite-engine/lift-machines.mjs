// The machines a lift is done on, for both apps: two leg presses, or the same
// curl machine at two gyms' ends, each with its own name, weights and records.
// The engine already keeps history per physical machine (gym-registry.mjs);
// this is what lets the lifter name them, set their weights and pick one.
// The web calls these with the training screen session, Android through the
// shared host (liftMachines, saveLiftMachine, useLiftMachine, removeLiftMachine).
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {resolveLoadingMode} from '../modules/next-engine/loading.js';
import {attachmentDisplayLabel} from './gym-registry.mjs';
import {resolveLoadInventory} from './load-inventory.mjs';

/** Machines the lifter added; a gym's own setup never makes or drops these. */
export const OWN_MACHINE='own:';
const GEAR=['barbell','bench','rack','dumbbell','machine','cable','smith','leg_press'];
const NEW_WEIGHTS={lb:{minimum:10,maximum:300,increment:10},kg:{minimum:5,maximum:150,increment:5}};
const no=(reason,message)=>({status:'lift_machines_not_changed',reason,message});
const num=n=>String(Number(n.toFixed(2)));

async function read(session){
    const s=await session.read(),rev=s?.workspaceRevision;
    const [dash,profile]=[await session.readGymDashboard({workspaceRevision:rev}),await session.readProfileDashboard({workspaceRevision:rev})];
    if(dash?.status!=='gym_registry_ready')return null;
    const reg=dash.registry,custom=profile?.status==='profile_dashboard_ready'?profile.profile.customExercises:[];
    return {rev,reg,gym:reg.gyms.find(g=>g.id===reg.defaultGymId)??null,baseOf:id=>custom.find(x=>x.exerciseId===id)?.baseExerciseId??id};
}
const onMachine=id=>EXERCISES.some(e=>e.id===id)&&['machine_stack','cable_stack','smith_total'].includes(resolveLoadingMode(id,GEAR));
const gridOf=stock=>stock?.inventory.kind==='grid'?{minimum:stock.inventory.minimum,maximum:stock.inventory.maximum,increment:stock.inventory.increment,unit:stock.inventory.unit}:null;

/**
 * The lift's machines at the default gym, the one its next workout uses first.
 * can: whether a machine makes sense for it (a cable, machine or Smith lift).
 * weights is null for a machine loaded with plates or not set up as a stack.
 */
export function liftMachinesView({gym,exerciseId,baseId=exerciseId}){
    if(!gym)return {status:'lift_machines_ready',exerciseId,can:false,gymId:null,gymLabel:null,machines:[],start:null};
    const m=gym.movements.find(x=>x.exerciseId===exerciseId),stockOf=v=>gym.stocks.find(s=>s.id===v.stockId);
    const can=onMachine(baseId),machines=(can&&m?.variants||[]).filter(v=>v.active).map(v=>{
        const weights=gridOf(stockOf(v)),grip=v.attachments.length===1&&v.attachments[0]!=='none'?attachmentDisplayLabel(v.attachments[0]):null;
        return {id:v.id,label:v.label,using:v.id===m.defaultId,own:v.id.startsWith(OWN_MACHINE),weights,
            text:[weights?num(weights.minimum)+'–'+num(weights.maximum)+' '+weights.unit+', '+num(weights.increment)+' '+weights.unit+' steps':'Loaded as set up in your gym',grip].filter(Boolean).join(' · ')};
    }).sort((a,b)=>Number(b.using)-Number(a.using));
    const unit=(m&&stockOf(m.variants.find(v=>v.id===m.defaultId)??m.variants[0])?.inventory.unit)??gym.stocks.find(s=>s.inventory?.unit)?.inventory.unit??'lb';
    return {status:'lift_machines_ready',exerciseId,can,gymId:gym.id,gymLabel:gym.label,machines,
        start:machines.find(x=>x.using)?.weights??{...NEW_WEIGHTS[unit],unit}};
}

async function change(session,exerciseId,mutate){
    const r=await read(session);
    if(!r?.gym)return no('GYM_REQUIRED','Set up a gym first.');
    const base=r.baseOf(exerciseId);
    if(!onMachine(base))return no('NOT_A_MACHINE_LIFT','Only cable, machine and Smith lifts have machines.');
    const gyms=structuredClone(r.reg.gyms),gym=gyms.find(g=>g.id===r.gym.id);
    const refused=mutate(gym,gym.movements.find(m=>m.exerciseId===exerciseId),base);
    if(refused)return refused;
    if(JSON.stringify(gyms)!==JSON.stringify(r.reg.gyms)){
        const rv=await session.reviewGymChange({workspaceRevision:r.rev,registryRevision:r.reg.revision,gyms,defaultGymId:r.reg.defaultGymId});
        if(rv?.status!=='gym_registry_review')return no(rv?.reason??'REFUSED',rv?.reason==='ACTIVE_WORKOUT_USES_THIS_EQUIPMENT'?'Finish this workout first. To use another machine now, switch it in the workout.':'That can\'t be saved. Check the weights.');
        const a=await session.acceptGymChange({fingerprint:rv.approvalFingerprint,accepted:true});
        if(!['gym_registry_update_ready','gym_registry_already_applied'].includes(a?.status))return no(a?.reason??'REFUSED','Not saved. Try again.');
    }
    return liftMachinesView({gym,exerciseId,baseId:base});
}

export async function liftMachinesOf(session,{exerciseId}={}){
    const r=await read(session);
    return r?liftMachinesView({gym:r.gym,exerciseId,baseId:r.baseOf(exerciseId)}):{status:'lift_machines_unavailable',reason:'GYM_REGISTRY_UNAVAILABLE'};
}

/** The engine's options with the machine each lift uses first, so a lift added or started without naming one goes there. */
export async function usedMachineFirst(session,options){
    const r=(options??[]).length?await read(session):null;
    if(!r)return options??[];
    const uses=o=>Number(r.reg.gyms.find(g=>g.id===o.gymId)?.movements.find(m=>m.exerciseId===o.exerciseId)?.defaultId===o.equipmentInstanceId);
    return options.map((o,i)=>[o,i]).sort(([a,i],[b,j])=>uses(b)-uses(a)||i-j).map(([o])=>o);
}

/**
 * The engine's options, each lift once. The engine lists a cable lift for every
 * attachment and machine it can use; in a list to pick from those read as
 * repeats. perMachine keeps one for each machine, whose name tells them apart.
 * The machine the lift uses first is the one kept; the list keeps its order.
 */
export async function eachLiftOnce(session,options,{perMachine=false}={}){
    const key=o=>perMachine?o.exerciseId+'|'+o.gymId+'|'+o.equipmentInstanceId:o.exerciseId,kept=new Map();
    for(const o of await usedMachineFirst(session,options))if(!kept.has(key(o)))kept.set(key(o),o);
    return [...new Set((options??[]).map(key))].map(k=>kept.get(k));
}

/** A new machine (machineId null), which the next workout then uses, or one renamed. weights: {minimum,maximum,increment} in the gym's unit. */
export async function saveLiftMachine(session,newId,{exerciseId,machineId=null,label,weights=null}={}){
    const name=typeof label==='string'?label.trim():'';
    if(!name||name.length>40)return no('MACHINE_NAME_REQUIRED','Give the machine a name of up to 40 letters.');
    return change(session,exerciseId,(gym,m)=>{
        const mine=m?.variants.find(v=>v.id===machineId);
        if(machineId!==null&&!mine)return no('MACHINE_NOT_FOUND','That machine is gone.');
        if(m?.variants.some(v=>v!==mine&&v.active&&v.label.trim().toLowerCase()===name.toLowerCase()))return no('MACHINE_NAME_TAKEN','This lift already has a machine with that name.');
        const start=liftMachinesView({gym,exerciseId}).start,unit=start.unit;
        const inventory=weights&&{kind:'grid',unit,minimum:weights.minimum,maximum:weights.maximum,increment:weights.increment};
        if(inventory&&(!(inventory.maximum>0)||resolveLoadInventory(inventory).status!=='inventory_ready'))return no('MACHINE_WEIGHTS_REQUIRED','Check the weights: lightest, heaviest and the step between.');
        if(mine){
            mine.label=name;
            if(inventory){
                // A gym's own stack can load other lifts too, so only an own machine's weights change here.
                if(!machineId.startsWith(OWN_MACHINE))return no('GYM_STACK_WEIGHTS','Change this one\'s weights in your gym.');
                const stock=gym.stocks.find(s=>s.id===mine.stockId);stock.inventory=inventory;stock.label=name;
            }
            return null;
        }
        const id=OWN_MACHINE+newId(),used=m?.variants.find(v=>v.id===m.defaultId)??m?.variants[0];
        gym.stocks.push({id,label:name,inventory:inventory??{kind:'grid',unit,minimum:start.minimum,maximum:start.maximum,increment:start.increment}});
        const variant={id,label:name,stockId:id,active:true,attachments:used?[...used.attachments]:['none'],defaultAttachmentId:used?.defaultAttachmentId??'none'};
        if(m){m.variants.push(variant);m.defaultId=id;}
        else gym.movements.push({exerciseId,defaultId:id,variants:[variant]});
        return null;
    });
}

/**
 * The machine for this lift from now on. During a workout only its sets still
 * to do move, and load is the first weight on a machine without history
 * (refused with NEEDS_WEIGHT until it is given).
 */
export async function useLiftMachine(session,{exerciseId,machineId,load=null}={}){
    const activeOf=s=>(s?.freestyleView??s?.view)?.activeWorkout;
    if(!activeOf(await session.read()))return change(session,exerciseId,(gym,m)=>{
        if(!m?.variants.some(v=>v.id===machineId&&v.active))return no('MACHINE_NOT_FOUND','That machine is gone.');
        m.defaultId=machineId;return null;
    });
    const attempt=async()=>{
        const s=await session.read(),active=activeOf(s);
        const row=active?.rows.find(r=>r.kind==='working'&&r.status==='pending'&&r.identity.exerciseId===exerciseId);
        if(!row)return no('NO_SETS_LEFT','Every set of this lift is done. The next workout can use another machine.');
        const {slotId,attachmentId}=row.identity,o=await session.readWorkoutEquipment({workspaceRevision:s.workspaceRevision,slotId}),to=o?.variants?.find(v=>v.id===machineId);
        if(!to)return no(o?.reason??'MACHINE_NOT_FOUND','That machine isn\'t set up at this workout\'s gym.');
        if(row.identity.equipmentInstanceId===machineId)return null;
        const done=active.rows.some(r=>r.identity.slotId===slotId&&r.status==='performed');
        const review=await session.reviewWorkoutEquipment({workspaceRevision:s.workspaceRevision,workoutRevision:o.workoutRevision,slotId,equipmentInstanceId:to.id,
            attachmentId:to.attachments.includes(attachmentId)?attachmentId:to.defaultAttachmentId,...(load>0?{calibrationLoad:load}:{}),...(done?{allowPartial:true}:{}),
            allowLiveCoaching:true,allowTechnique:true,allowWarmups:true,allowRampResize:true,allowWarmupRestart:true});
        if(review?.status!=='equipment_switch_review')return /CALIBRATION_REQUIRED/.test(review?.reason??'')?
            {...no('NEEDS_WEIGHT','No history on that machine yet. Enter a first weight it can load.'),unit:to.unit}:
            no(review?.reason??'REFUSED','This lift can\'t change machine now. The next workout can use it.');
        const a=await session.acceptWorkoutEquipment({workspaceRevision:s.workspaceRevision,review,accepted:true});
        return a?.status==='training_ready'?null:no(a?.reason??'REFUSED',a?.reason==='FIRST_EXPOSURE_EQUIPMENT_SWITCH_REQUIRES_REVIEW'?
            'This is the lift\'s first session, so its weights are still being found. Pick the machine for next time in the lift\'s details.':'Not switched. Try again.');
    };
    let refused=await attempt();
    // A clock that jumped (the phone slept) is recovered once, as the loggers do.
    if(/CLOCK/.test(refused?.reason??'')){
        const s=await session.read(),w=activeOf(s);
        const r=w&&await session.recoverClock({workspaceRevision:s.workspaceRevision,workoutRevision:w.revision,choice:w.timer?'restart_remaining':'dismiss_countdown',accepted:true});
        if(r?.status==='training_ready')refused=await attempt();
    }
    return refused??{...await liftMachinesOf(session,{exerciseId}),switched:machineId};
}

/** Takes a machine out of the lists. Its workouts and records stay. The lift's only machine stays. */
export async function removeLiftMachine(session,{exerciseId,machineId}={}){
    return change(session,exerciseId,(gym,m)=>{
        const mine=m?.variants.find(v=>v.id===machineId&&v.active),others=m?.variants.filter(v=>v.active&&v!==mine)??[];
        if(!mine)return no('MACHINE_NOT_FOUND','That machine is gone.');
        if(!others.length)return no('ONLY_MACHINE','This is the lift\'s only machine. Add another one first.');
        mine.active=false;if(m.defaultId===machineId)m.defaultId=others[0].id;
        return null;
    });
}

/**
 * A gym set up again (gym) over the way it was (prior), both as registry gyms.
 * Every stock and machine it had stays known, so no history loses its machine:
 * the lifter's own machines stay in use, what the new setup leaves out is
 * switched off, and the machine picked for a lift stays picked while it can.
 */
export function keepMachines(gym,prior){
    if(!prior)return gym;
    for(const st of prior.stocks)if(!gym.stocks.some(x=>x.id===st.id))gym.stocks.push(st);
    const kept=v=>v.id.startsWith(OWN_MACHINE)?v:{...v,active:false};
    for(const was of prior.movements){
        const now=gym.movements.find(m=>m.exerciseId===was.exerciseId);
        const variants=now?[...now.variants.map(v=>{const o=was.variants.find(x=>x.id===v.id);return o?{...v,attachments:[...new Set([...v.attachments,...o.attachments])]}:v;}),
            ...was.variants.filter(o=>!now.variants.some(v=>v.id===o.id)).map(kept)]:was.variants.map(kept);
        const on=id=>variants.some(v=>v.id===id&&v.active);
        const defaultId=on(was.defaultId)?was.defaultId:now&&on(now.defaultId)?now.defaultId:variants.find(v=>v.active)?.id??null;
        if(now)Object.assign(now,{variants,defaultId});else gym.movements.push({...was,variants,defaultId});
    }
    return gym;
}
