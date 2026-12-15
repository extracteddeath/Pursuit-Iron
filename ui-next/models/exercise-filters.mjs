// Exercise library filters, shared by Exercises and ExerciseFilters (in memory,
// per session; nothing is stored). Muscle uses the catalog's primary muscles,
// equipment the catalog's equipment tags, "available here" the active gym's
// registered movements, movement the catalog's movementFamily.
export const filters={muscles:[],equip:[],here:false,moves:[],favs:false,recent:false};
export const MUSCLES=[['chest','Chest'],['back','Back'],['lats','Lats'],['upper_back','Upper back'],['traps','Traps'],['front_delts','Front delts'],['side_delts','Side delts'],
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
    const prim=Object.entries(e.muscles??{}).filter(([,c])=>c.role==='primary').map(([m])=>m);
    if(f.muscles.length&&!f.muscles.some(m=>prim.includes(m)))return false;
    if(f.equip.length&&!eqOf(e).some(x=>f.equip.includes(x)))return false;
    if(f.here&&ctx.here&&!ctx.here.has(e.id))return false;
    if(f.moves.length&&!f.moves.includes(e.movementFamily))return false;
    if(f.favs&&!ctx.favs.has(e.id))return false;
    if(f.recent&&!ctx.recent.has(e.id))return false;
    return true;
}
