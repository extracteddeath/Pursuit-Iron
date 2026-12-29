// Exercise library filters, shared by Exercises and ExerciseFilters (in memory,
// per session; nothing is stored). Muscle uses the catalog's primary muscles,
// equipment the catalog's equipment tags, "available here" the active gym's
// registered movements, movement the catalog's movementFamily.
import {validGymRegistry} from '../../rewrite-engine/gym-registry.mjs';
import {rankExercises,recordedRowScope} from './discovery-trends.mjs';
import {primaryRegions} from '../../rewrite-engine/exercise-groups.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {gearAllows,gymGear} from '../../rewrite-engine/gym-gear.mjs';

export const filters={muscles:[],equip:[],here:false,moves:[],favs:false,recent:false};
export const MUSCLES=[['chest','Chest'],['lats','Lats'],['upper_back','Upper back'],['lower_back','Lower back'],['traps','Traps'],['front_delts','Front delts'],['side_delts','Side delts'],
    ['rear_delts','Rear delts'],['biceps','Biceps'],['triceps','Triceps'],['forearms','Forearms'],['quads','Quads'],['hamstrings','Hamstrings'],['glutes','Glutes'],
    ['calves','Calves'],['adductors','Adductors'],['core','Core']];
export const EQUIP=[['barbell','Barbell'],['dumbbell','Dumbbell'],['cable','Cable'],['machine','Machine'],['bodyweight','Bodyweight']];
const eqOf=e=>{const q=(e.equipment??[]).filter(x=>!['bench','rack'].includes(x));
    return q.length?q.map(x=>/^machine|leg_press|smith|pec_deck/.test(x)?'machine':/^cable/.test(x)?'cable':/dumbbell/.test(x)?'dumbbell':/barbell|ez_bar|trap_bar/.test(x)?'barbell':x):['bodyweight'];};
export const words=s=>String(s??'').replace(/[_-]+/g,' ').replace(/^./,c=>c.toUpperCase());
export function activeCount(f=filters){return f.muscles.length+f.equip.length+f.moves.length+(f.here?1:0)+(f.favs?1:0)+(f.recent?1:0);}
export function clearFilters(){Object.assign(filters,{muscles:[],equip:[],here:false,moves:[],favs:false,recent:false});}
// ctx: {favs:Set, recent:Set, here:Set|null}
export function matches(e,ctx,f=filters){
    // "back" lifts by their region: Lats or Upper back, never "Back".
    const prim=primaryRegions(e);
    if(f.muscles.length&&!f.muscles.some(m=>prim.includes(m)))return false;
    if(f.equip.length&&!eqOf(e).some(x=>f.equip.includes(x)))return false;
    if(f.here&&!ctx.here?.has(e.id))return false;
    if(f.moves.length&&!f.moves.includes(e.movementFamily))return false;
    if(f.favs&&!ctx.favs.has(e.id))return false;
    if(f.recent&&!ctx.recent.has(e.id))return false;
    return true;
}

// A registered, active setup is not a claim that its stock is calibrated.
// Deferred stock still requires the ordinary workout-local confirmation.
export function discoveryGymContext(dashboard,workspaceRevision){
    const reg=dashboard?.registry;
    if(dashboard?.status!=='gym_registry_ready'||dashboard.workspaceRevision!==workspaceRevision||!validGymRegistry(reg))
        return {gym:null,here:null};
    const gym=reg.gyms.find(g=>g.active&&g.id===reg.defaultGymId)??null;
    // Lifts set up at the gym, and any catalog lift its gear allows: a bodyweight lift
    // needs nothing, so the planner can pick it there (Frog Pump, Dec 29 audit).
    if(!gym)return {gym:null,here:null};
    const here=new Set(gym.movements.filter(m=>m.variants.some(v=>v.active)).map(m=>m.exerciseId)),gear=gymGear(gym);
    if(gear)for(const e of EXERCISES)if(gearAllows(e,gear))here.add(e.id);
    return {gym,here};
}
export function discoveryRecent(history,workspaceRevision){
    const result=new Set();
    if(history?.status==='training_history_ready'&&history.workspaceRevision===workspaceRevision)
        for(const w of history.workouts??[])for(const r of w.rows??[])
            if(recordedRowScope(r))result.add(r.identity.exerciseId);
    return result;
}
export function filterExerciseCatalog(catalog,query,ctx,f=filters){
    return rankExercises(catalog,query).filter(e=>matches(e,ctx,f));
}
// Draft-only registry edit: keep all historical identities and the invariant
// that the default is an active variant. Actual mutation requires review.
export function setDiscoveryVariantActive(movement,variantId,active){
    if(!movement||typeof active!=='boolean'||!Array.isArray(movement.variants))return false;
    const variant=movement.variants.find(v=>v.id===variantId);
    if(!variant||variant.active===active)return false;
    const others=movement.variants.filter(v=>v.id!==variantId&&v.active);
    // Preserve the existing management policy: do not disable the last
    // active variant from this quick control.
    if(!active&&!others.length)return false;
    variant.active=active;
    if(!active&&movement.defaultId===variantId)movement.defaultId=others[0].id;
    else if(active&&movement.defaultId===null)movement.defaultId=variantId;
    return true;
}
