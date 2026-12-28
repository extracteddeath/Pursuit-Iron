// The exercise library the Android app shows, written from the engine's own
// catalog on every build so the two can't drift apart:
//   node native/tools/exercise-catalog.mjs out.json
// What a lift is, trains and needs is the engine's. Only the words the phone
// groups and filters by (pattern, bench angle, equipment) are worked out here.
import {writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {gearSetups} from '../../rewrite-engine/gym-gear.mjs';
import {rankExercises} from '../../rewrite-engine/discovery-trends.mjs';
import {displayName} from '../../rewrite-engine/catalog-contract.mjs';

const GROUP={chest:'Chest',back:'Back',traps:'Back',lower_back:'Back',neck:'Back',quads:'Legs',hamstrings:'Legs',glutes:'Legs',calves:'Legs',adductors:'Legs',abductors:'Legs',
    side_delts:'Shoulders',front_delts:'Shoulders',rear_delts:'Shoulders',biceps:'Arms',triceps:'Arms',forearms:'Arms',core:'Core'};
const PATTERN={chest_adduction:'ChestIsolation',horizontal_pull:'HorizontalPull',vertical_pull:'VerticalPull',shoulder_extension:'VerticalPull',rear_delt:'RearDelt',lateral_raise:'LateralDelt',
    vertical_press:'VerticalPush',elbow_flexion:'BicepsCurl',elbow_extension:'TricepsExtension',squat:'Squat',leg_press:'Squat',knee_extension:'QuadIsolation',hip_hinge:'Hinge',
    knee_flexion:'HamstringIsolation',hip_extension:'GluteIsolation',hip_abduction:'GluteIsolation',hip_adduction:'HipAdduction',calf:'CalfRaise',dorsiflexion:'CalfRaise',core:'Core',
    shrug:'ForearmTrap',wrist_flexion:'ForearmTrap',wrist_extension:'ForearmTrap',wrist_deviation:'ForearmTrap',grip:'ForearmTrap',neck:'Neck'};
const ATTACHMENT={rope:'Rope',dual_rope:'Rope',straight_bar:'StraightBar',ez_bar:'EzBar',v_bar:'VBar',handle:'SingleHandle',lat_bar:'LatBar',neutral_grip:'MagGrip',ankle_strap:'Cuff'};
const muscle=m=>({core:'Core',lower_back:'Low back'})[m]??m.replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());

const ORDER=new Map([...EXERCISES].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id)).map((e,i)=>[e.id,i]));

function entry(e){
    const setups=gearSetups(e),first=setups?.[0]??e.equipment,need=new Set(first),has=(...k)=>k.some(x=>need.has(x));
    const role=r=>Object.entries(e.muscles).filter(([,m])=>m.role===r).map(([m])=>m);
    const angle=/\bdecline\b/i.test(e.name)||has('declinebench')?'Decline':/\bincline\b/i.test(e.name)||has('inclinebench')?'Incline':has('bench')?'Flat':'None';
    const press=e.movementFamily==='horizontal_press',single=/lunge|split squat|step-?up|pistol|single-leg|cossack|shrimp/i.test(e.name);
    const pattern=press?(angle==='Incline'?'InclinePush':angle==='Decline'?'DeclinePush':'HorizontalPush'):e.movementFamily==='squat'&&single?'Lunge':PATTERN[e.movementFamily];
    const cable=first.some(k=>['cable','dualcable','latpulldown','cablerow'].includes(k)),attached=first.find(k=>k.startsWith('attachment:'))?.slice(11);
    const type=has('smith')?'Smith':has('trapbar')?'TrapBar':has('ezbar')?'EzBar':has('barbell','landmine')?'Barbell':cable?'Cable':has('dumbbell')?'Dumbbell':has('kettlebell')?'Kettlebell':
        has('bands')?'Band':first.every(k=>['bodyweight','bench','inclinebench','declinebench','pullup_bar','pullup','dip','rack'].includes(k))?'Bodyweight':'Machine';
    const primary=role('primary'),reps=e.preferredReps?.hypertrophy??e.practicalReps??[8,12];
    if(!pattern||!GROUP[primary[0]])throw Error('No pattern or group for '+e.id);
    return {id:e.id,name:displayName(e),group:GROUP[primary[0]],pattern,equipment:type,angle,attachment:ATTACHMENT[attached]??'None',primary:primary.map(muscle),secondary:role('secondary').map(muscle),
        reps,rest:e.flags.barbell&&e.flags.compound?180:e.flags.compound?120:75,
        // Any one setup is enough, in the gym's item names; null: no gym item stands for it yet.
        setups,
        // The words search looks in besides the name (rankExercises), and the place in its name order.
        aliases:[e.aliases??[]].flat(Infinity).join(' '),direct:Object.entries(e.muscles).filter(([,m])=>m.role==='primary'||m.credit===1).map(([m])=>m).join(' '),
        other:[e.movementFamily,e.legacyPart,e.legacySubregion,...Object.keys(e.muscles),e.equipment,e.equipmentAlternatives].flat(Infinity).filter(Boolean).join(' '),order:ORDER.get(e.id)};
}
const out=process.argv[2];mkdirSync(dirname(out),{recursive:true});
writeFileSync(out,JSON.stringify(EXERCISES.map(entry)));
// What the engine finds for some searches, for ExerciseLibraryTest.
const SEARCHES=['bench','db bench','barbell bench press','Cable biceps','rope','incline  DB','lats','hams','abs','flye','squat smith','45° back','skull','row chest-supported','zzz','kettlebell'];
if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify(Object.fromEntries(SEARCHES.map(q=>[q,rankExercises(EXERCISES,q).map(e=>e.id)]))));
