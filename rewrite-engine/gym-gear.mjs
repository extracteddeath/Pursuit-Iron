// What a gym actually has, item by item: bars, benches, free weights, each
// machine, cable stations and cable attachments. The engine's builder takes a
// coarse list where "machine" means every machine and "cable" every station
// with every attachment, so a program could use equipment the gym doesn't
// have. The detailed list decides which lifts the gym can do; the ones it
// can't go to the engine as exclusions next to the coarse list.
//
// A gym stores the detail as extra names in its own equipment list, next to
// the coarse ones, with GEAR_MARK saying the list is complete. Gyms saved
// before this have no mark and exclude nothing until their list is edited.
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {catalogExerciseEligible} from './catalog-contract.mjs';
import {BUILDER_EQUIPMENT} from './browser-builder-choices.mjs';

export const GEAR_MARK='gear:v1';
export const GEAR_GROUPS=Object.freeze([
    ['Bars',[['barbell','Barbell'],['ezbar','EZ curl bar'],['trapbar','Trap / hex bar'],['landmine','Landmine']]],
    ['Benches and racks',[['rack','Squat rack'],['bench','Flat bench'],['inclinebench','Adjustable / incline bench'],['declinebench','Decline bench'],
        ['preacher','Preacher bench'],['pullup_bar','Pull-up bar'],['dip','Parallel dip bars'],['reversehyper','Reverse hyper']]],
    ['Free weights',[['dumbbell','Dumbbells'],['kettlebell','Kettlebells'],['bands','Resistance bands']]],
    ['Small equipment',[['abwheel','Ab wheel'],['wristroller','Wrist roller'],['gripper','Hand gripper'],['neckharness','Neck harness']]],
    ['Leg machines',[['leg_press','Leg press'],['hacksquat','Hack squat'],['vsquat','V-squat'],['pendulum','Pendulum squat'],['beltsquat','Belt squat'],
        ['legext','Leg extension'],['legcurl','Seated leg curl'],['lyinglegcurl','Lying leg curl'],['standinglegcurl','Standing leg curl'],
        ['hipthrustmachine','Hip thrust machine'],['kickback','Glute kickback machine'],['abduction','Hip abduction'],['adduction','Hip adduction'],
        ['calfmachine','Standing calf raise'],['seatedcalf','Seated calf raise'],['donkeycalf','Donkey calf raise']]],
    ['Upper body machines',[['smith','Smith machine'],['machinepress','Chest press'],['inclinepress','Incline chest press'],['pecdeck','Pec deck / reverse fly'],['dipmachine','Seated dip machine'],
        ['machineshoulder','Shoulder press'],['machinelatraise','Lateral raise'],['machinerow','Row / chest-supported row'],['machinepullover','Pullover'],
        ['assisted','Assisted pull-up / dip'],['machineshrug','Shrug machine'],['machinecurl','Curl machine'],['machineext','Triceps machine'],['machinecrunch','Ab crunch machine']]],
    ['Cable stations',[['cable','Adjustable cable / functional trainer'],['dualcable','Two cables / crossover'],['latpulldown','Lat pulldown'],['cablerow','Seated cable row']]],
    ['Cable attachments',[['attachment:handle','Single / D-handles'],['attachment:rope','Rope'],['attachment:dual_rope','Double Rope (two ropes)'],['attachment:straight_bar','Straight bar'],
        ['attachment:ez_bar','EZ bar attachment'],['attachment:v_bar','V-bar / close grip'],['attachment:lat_bar','Lat bar'],['attachment:neutral_grip','Neutral-grip bar'],['attachment:ankle_strap','Ankle cuff / strap'],['attachment:wrist_cuff','Wrist cuff']]]
]);
export const GEAR_LABEL=Object.freeze(Object.fromEntries(GEAR_GROUPS.flatMap(([,items])=>items)));
export const ALL_GEAR=Object.freeze(Object.keys(GEAR_LABEL));
const inGroup=name=>GEAR_GROUPS.find(([g])=>g===name)[1].map(([k])=>k);
export const CABLE_STATIONS=Object.freeze(inGroup('Cable stations')),CABLE_ATTACHMENTS=Object.freeze(inGroup('Cable attachments'));
const LEG_MACHINES=inGroup('Leg machines'),UPPER_MACHINES=inGroup('Upper body machines').filter(k=>k!=='smith');
// Items the engine's one word "machine" stands for.
const MACHINES=[...LEG_MACHINES,...UPPER_MACHINES,'reversehyper'];

// Lifts whose catalog setup isn't exact enough: a bare "machine", a flat bench
// for an incline lift, or two different machines under one name. Each entry is
// a list of setups; any one of them is enough.
const SETUPS={
    machine_press:[['machinepress']],'incline-machine-press':[['inclinepress']],'machine-dip':[['dipmachine']],
    rear_delt_fly:[['pecdeck']],machine_ohp:[['machineshoulder']],'viking-press':[['landmine']],
    hack_squat:[['hacksquat']],'v-squat':[['vsquat']],'pendulum-squat':[['pendulum']],
    leg_extension:[['legext']],seated_leg_curl:[['legcurl']],'lying-curl':[['lyinglegcurl']],'single-lying-curl':[['lyinglegcurl']],'standing-curl':[['standinglegcurl']],
    standing_calf:[['calfmachine']],'seated-calf':[['seatedcalf']],'donkey-calf':[['donkeycalf']],
    preacher_curl:[['preacher','dumbbell'],['preacher','barbell'],['preacher','ezbar']],
    hip_thrust:[['barbell','bench'],['smith','bench'],['hipthrustmachine']],
    'kb-swing':[['kettlebell'],['dumbbell']],'kb-gorilla-row':[['kettlebell'],['dumbbell']],
    skullcrusher:[['ezbar','bench'],['barbell','bench']],'pjr-pullover':[['ezbar','bench'],['barbell','bench']],'california-press':[['ezbar','bench'],['barbell','bench']],
    'ab-wheel':[['abwheel']],'wrist-roller':[['wristroller']],gripper:[['gripper']],'neck-harness':[['neckharness']],
    'single-leg-press':[['leg_press']],'leg-press-calf':[['leg_press']],
    chest_supported_row:[['machinerow']],incline_db_press:[['dumbbell','inclinebench']],incline_smith:[['smith','inclinebench']]
};
// Every cable lift: station, the attachments that suit it (any one), and
// anything else it needs. Two cables means a crossover or two columns.
const c=(attachments,station='cable',...also)=>[station,attachments.split(' '),also];
const CABLE_LIFTS={
    cable_fly:c('handle','dualcable'),'inc-cable-fly':c('handle','dualcable'),'high-cable-fly':c('handle','dualcable'),'cable-crossover':c('handle','dualcable'),
    'cable-press':c('handle','dualcable'),'incline-cable-press':c('handle','dualcable','inclinebench'),'cable-rear-fly':c('handle','dualcable'),'cable-y-raise':c('handle','dualcable'),
    'seated-incline-curl':c('handle','dualcable','inclinebench'),
    cable_lateral_raise:c('handle'),'leaning-lat-raise':c('handle'),'single-cable-raise':c('handle'),'cable-behind-back-lateral':c('handle'),'seated-cable-lat-raise':c('handle'),
    'cuff-cable-lat-raise':c('wrist_cuff'),'cable-front-raise':c('handle straight_bar rope'),'single-cable-rear-fly':c('handle'),'cable-rear-delt-row':c('handle rope straight_bar'),
    'face-pull':c('rope'),'low-to-high-face-pull':c('rope'),'cable-face-shrug':c('rope'),'cable-shrug':c('straight_bar handle'),'cable-upright-row':c('straight_bar ez_bar rope'),
    cable_curl:c('straight_bar ez_bar'),'ez-cable-curl':c('ez_bar'),'bayesian-curl':c('handle'),'single-cable-curl':c('handle'),'cable-behind-back-curl':c('handle'),'rope-hammer-curl':c('rope'),
    cable_triceps:c('rope straight_bar ez_bar v_bar'),pushdown:c('straight_bar'),'straight-bar-pushdown':c('straight_bar'),'underhand-pushdown':c('straight_bar ez_bar'),
    'rope-pushdown':c('rope'),'dual-rope-pushdown':c('dual_rope'),'ez-pushdown':c('ez_bar'),'v-bar-pushdown':c('v_bar'),'single-pushdown':c('handle'),
    overhead_cable_triceps:c('rope ez_bar straight_bar'),'oh-cable-ext':c('rope'),'leaning-cable-ohext':c('rope'),'cable-tri-kickback':c('handle'),'cable-cross-body-extension':c('handle'),
    'cable-wrist-curl':c('straight_bar'),'cable-radial-dev':c('handle'),
    cable_crunch:c('rope'),'cable-reverse-crunch':c('ankle_strap'),'cable-woodchop':c('handle rope'),woodchopper:c('handle rope'),pallof:c('handle rope'),'cable-side-bend':c('handle'),
    'cable-kickback':c('ankle_strap'),'cable-abduction':c('ankle_strap'),'standing-cable-abduction':c('ankle_strap'),'cable-adduction':c('ankle_strap'),
    'pull-through':c('rope'),'cable-rdl':c('straight_bar rope v_bar'),
    'straight-pulldown':c('straight_bar rope lat_bar'),'cable-pullover':c('rope straight_bar lat_bar'),'cable-serratus':c('straight_bar rope handle'),
    'lat-pulldown':c('lat_bar','latpulldown'),'wide-pulldown':c('lat_bar','latpulldown'),'close-pulldown':c('v_bar neutral_grip','latpulldown'),neutral_pulldown:c('neutral_grip v_bar','latpulldown'),
    'underhand-pulldown':c('lat_bar straight_bar','latpulldown'),'one-arm-pulldown':c('handle','latpulldown'),
    'seated-row':c('v_bar neutral_grip handle','cablerow'),'close-cable-row':c('v_bar','cablerow'),'wide-cable-row':c('lat_bar','cablerow'),'underhand-cable-row':c('straight_bar lat_bar','cablerow'),
    'rope-cable-row':c('rope','cablerow'),'dual-cable-row':c('handle','cablerow'),'single-cable-row':c('handle','cablerow')
};
const ALIAS={legpress:'leg_press',pullup:'pullup_bar'};
// Two cables or a crossover also does everything one adjustable cable does.
const withImplied=gear=>{const s=new Set(gear);if(s.has('dualcable'))s.add('cable');return s;};

// Every setup of a lift in detailed names, or null when a name has no item in
// the list. Never infer parallel bars from an assisted dip or a seated machine.
export function gearSetups(ex){
    if(Object.hasOwn(CABLE_LIFTS,ex.id)){const [station,attachments,also]=CABLE_LIFTS[ex.id];return attachments.map(a=>[station,'attachment:'+a,...also]);}
    if(Object.hasOwn(SETUPS,ex.id))return SETUPS[ex.id];
    const setup=(ex.equipment??[]).filter(k=>k!=='bodyweight').map(k=>ALIAS[k]??k);
    return setup.every(k=>Object.hasOwn(GEAR_LABEL,k)&&k!=='cable')?[setup]:null;
}
// The one word both apps show for what a lift is done with (Exercises rows,
// Android's library): the first setup that does it, as a kind of gear. Machines
// of every sort read "Machine"; bars, benches and racks alone read "Bodyweight";
// small equipment (an ab wheel, a wrist roller) is its own kind, named by its item.
export const GEAR_KIND_WORD=Object.freeze({Smith:'Smith',TrapBar:'Trap bar',EzBar:'EZ bar',Barbell:'Barbell',Cable:'Cable',Dumbbell:'Dumbbell',
    Kettlebell:'Kettlebell',Band:'Bands',Bodyweight:'Bodyweight',Small:'Small equipment',Machine:'Machine'});
const SMALL_GEAR=new Set(GEAR_GROUPS.find(([name])=>name==='Small equipment')?.[1].map(([k])=>k)??[]);
export function gearKind(ex){
    const first=gearSetups(ex)?.[0]??ex.equipment??[],need=new Set(first),has=(...k)=>k.some(x=>need.has(x));
    const cable=first.some(k=>['cable','dualcable','latpulldown','cablerow'].includes(k));
    return has('smith')?'Smith':has('trapbar')?'TrapBar':has('ezbar')?'EzBar':has('barbell','landmine')?'Barbell':cable?'Cable':has('dumbbell')?'Dumbbell':has('kettlebell')?'Kettlebell':
        has('bands')?'Band':first.every(k=>['bodyweight','bench','inclinebench','declinebench','pullup_bar','pullup','dip','rack'].includes(k))?'Bodyweight':
        first.some(k=>SMALL_GEAR.has(k))?'Small':'Machine';
}
// The word a lift's row shows: small equipment by its own item ("Ab wheel"), every other kind by its kind.
export function gearWord(ex){
    const kind=gearKind(ex);
    if(kind!=='Small')return GEAR_KIND_WORD[kind];
    const item=(gearSetups(ex)?.[0]??ex.equipment??[]).find(k=>SMALL_GEAR.has(k));
    return GEAR_LABEL[item]??GEAR_KIND_WORD.Small;
}
export function gearAllows(ex,gear){
    const have=withImplied(gear),setups=gearSetups(ex);
    return !!setups&&setups.some(s=>s.every(k=>have.has(k)));
}
// The engine's coarse list for a detailed one.
export function coarseEquipment(gear){
    const have=new Set(gear),on=new Set(BUILDER_EQUIPMENT.filter(k=>have.has(k)));
    if(MACHINES.some(k=>have.has(k)))on.add('machine');
    if(CABLE_STATIONS.some(k=>have.has(k)))on.add('cable');else on.delete('cable');
    // These lifts are only listed to the engine under the bar, bench or weight they are like.
    if(['ezbar','trapbar','landmine'].some(k=>have.has(k)))on.add('barbell');
    if(['inclinebench','declinebench','preacher'].some(k=>have.has(k)))on.add('bench');
    if(have.has('kettlebell'))on.add('dumbbell');
    return BUILDER_EQUIPMENT.filter(k=>on.has(k));
}
// Lifts the coarse list would allow and the gym can't do.
export function gearExclusions(gear,catalog=EXERCISES){
    if(!gear)return [];
    const coarse=new Set(coarseEquipment(gear));
    return catalog.filter(ex=>catalogExerciseEligible(ex,coarse,true,new Set())&&!gearAllows(ex,gear)).map(ex=>ex.id);
}
// A detailed starting point for a coarse list: everything it stands for.
export function gearFromCoarse(list){
    const have=new Set(list),on=new Set(ALL_GEAR.filter(k=>have.has(k)));
    if(have.has('machine'))for(const k of MACHINES)on.add(k);
    if(have.has('cable'))for(const k of [...CABLE_STATIONS,...CABLE_ATTACHMENTS])if(!['attachment:dual_rope','attachment:wrist_cuff','attachment:ankle_strap'].includes(k))on.add(k);
    return ALL_GEAR.filter(k=>on.has(k));
}
const COMMERCIAL=['barbell','ezbar','rack','bench','inclinebench','preacher','pullup_bar','dumbbell','leg_press','legext','legcurl','lyinglegcurl','abduction','adduction','seatedcalf',
    'smith','machinepress','pecdeck','machineshoulder','machinerow','assisted','cable','dualcable','latpulldown','cablerow',
    'attachment:handle','attachment:rope','attachment:straight_bar','attachment:ez_bar','attachment:v_bar','attachment:lat_bar'];
export const GEAR_PRESETS=Object.freeze({full:ALL_GEAR,standard:Object.freeze(ALL_GEAR.filter(k=>COMMERCIAL.includes(k))),
    home:Object.freeze(['barbell','rack','bench','pullup_bar','dumbbell']),dumbbell:Object.freeze(['bench','dumbbell'])});

export const hasGear=gym=>(gym?.equipment??[]).includes(GEAR_MARK);
// The gym's detailed list, or null when it was saved without one.
export const gymGear=gym=>hasGear(gym)?ALL_GEAR.filter(k=>gym.equipment.includes(k)):null;
// The list to show for editing: the saved one, or what its coarse list stands for.
export const editableGear=gym=>gymGear(gym)??gearFromCoarse((gym?.equipment??[]).map(k=>ALIAS[k]??k));
// What a gym stores: the detailed names and the mark. "machine" is added for
// readers that only know the coarse names.
export const storedEquipment=gear=>[...ALL_GEAR.filter(k=>gear.includes(k)),...(MACHINES.some(k=>gear.includes(k))?['machine']:[]),GEAR_MARK];
// One builder equipment choice from a gym or a hand-picked list.
export const gearChoice=(gear,{source,key,label})=>({source,key,label,list:coarseEquipment(gear),gear:[...gear]});
