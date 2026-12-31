// Stage 0: saves made by the 1189 code, one after each edit, as Haiden would make them.
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {randomUUID} from 'node:crypto';
const ROOT=process.env.ROOT,OUT=process.env.OUT??'/tmp/rb/corpus';
const {createSharedEngine}=await import(ROOT+'/rewrite-engine/shared-host.mjs');
let clock=Date.parse('2026-12-29T15:00:00Z');
const e=await createSharedEngine({today:'2026-12-29',newId:randomUUID,now:()=>clock+=200});
let RAW=null;const call=async(m,a)=>{const j=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));if(j.saved)RAW=j.saved;if(j.error)console.log('ERR',m,j.error,j.message);return j.result;};
const save=(name,note)=>{writeFileSync(`${OUT}/${name}.json.gz`,gzipSync(typeof RAW==='string'?RAW:JSON.stringify(RAW)));console.log('saved',name,note??'');};
await call('registerHostGym',{id:'home',label:'Home',unit:'lb',equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','pullup_bar'],
  barbell:{barWeight:45,platePairs:[{weight:45,pairs:8},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]},dumbbells:{minimum:5,maximum:150,increment:5},
  stations:[{id:'cable1',kind:'cable',label:'Cable',minimum:5,maximum:300,increment:5,attachments:['rope','straight_bar','handle']},{id:'machine1',kind:'machine',label:'Machine',minimum:10,maximum:400,increment:5}]});
const lifts=JSON.parse(process.env.LIFTS);
const draft={name:'SekuFit-style ULPPL',state:{kind:1,goal:2,exp:2,split:'ulppl',days:5,len:90,mus:{chest:1,biceps:1,triceps:1,traps:1,forearms:1}},
  adv:{equipment:'full',barbellCap:1,allowSupersets:false,allowBodyweight:false},
  blocks:[{phase:'hypertrophy_accumulation',weeks:10},{phase:'strength_accumulation',weeks:5},{phase:'peak',weeks:3}],lifts};
const c=await call('createPlanFromDraft',draft);console.log('create',c?.status,c?.reason??'');save('c0-created');
const ed=async(weekId)=>call('programEditor',weekId?{weekId}:{});
let v=await ed();const days=v?.days??v?.view?.days;
console.log('editor keys',Object.keys(v??{}).join(','));
const rows=(days??[]).flatMap(d=>(d.rows??d.lifts??[]).map(r=>({...r,dayId:d.dayId??r.dayId})));
console.log('rows',rows.length,JSON.stringify(rows[0]).slice(0,300));
const W=v.weekId??v.week?.id;
const pick=(re)=>rows.find(r=>re.test(r.exerciseId));
const opts=async r=>((await call('programSwapOptions',{weekId:W,dayId:r.dayId,slotId:r.slotId}))?.options??[]).map(o=>o.exerciseId);
// 1. block swap of an accessory
let r=pick(/lateral|lat_raise|lat-raise/);let o=await opts(r);console.log('swap',r.exerciseId,'->',o[0]);
console.log(' ',JSON.stringify(await call('swapProgramLift',{weekId:W,dayId:r.dayId,slotId:r.slotId,exerciseId:o[0]})).slice(0,200));save('c1-swap');
// 2. sets and rest
r=pick(/curl/);console.log('targets',r.exerciseId,r.sets,r.restSeconds);
console.log(' ',JSON.stringify(await call('setProgramTargets',{weekId:W,dayId:r.dayId,slotId:r.slotId,sets:(r.sets??3)+1,restSeconds:(r.restSeconds??90)+30})).slice(0,200));save('c2-targets');
// 3. ban with swap
r=pick(/pushdown|triceps|tri/);console.log('ban',r.exerciseId);
console.log(' ',JSON.stringify(await call('banLift',{exerciseId:r.exerciseId,banned:true,swap:true})).slice(0,200));save('c3-ban');
// 4. own lift
const d5=days.at(-1).dayId;
console.log('own',JSON.stringify(await call('saveOwnLift',{action:'add',dayId:d5,exerciseId:'neck-extension',sets:2})).slice(0,200));save('c4-own');
// 5. swap a lift with an amplifier in week 7
const p7=(await call('read'))?.view?.plan?.weeks?.find(w=>w.absoluteWeek===7&&w.sessions.some(s=>s.exercises.some(x=>x.prescription?.advancedTechnique)));
if(p7){const s=p7.sessions.find(s=>s.exercises.some(x=>x.prescription?.advancedTechnique)),x=s.exercises.find(x=>x.prescription?.advancedTechnique);
  const oo=((await call('programSwapOptions',{weekId:p7.id,dayId:s.dayId,slotId:x.slotId}))?.options??[]).map(o=>o.exerciseId);
  console.log('amp swap',x.exerciseId,x.prescription.advancedTechnique.type,'->',oo[0]);
  console.log(' ',JSON.stringify(await call('swapProgramLift',{weekId:p7.id,dayId:s.dayId,slotId:x.slotId,exerciseId:oo[0]})).slice(0,200));save('c5-ampswap');}
// 6. train the first workout
const s=await call('read');const ex=s?.view?.nextSession?.session?.exercises??[];
const done=await call('recordWorkout',{exercises:ex.map(x=>({slotId:x.slotId,sets:Array.from({length:x.sets},()=>({load:50,reps:(x.prescription?.reps?.[0]??8)}))}))});
console.log('workout',done?.status,done?.reason??'',done?.completed);save('c6-trained');
// 7. a swap after training
v=await ed();const rows2=(v.days??[]).flatMap(d=>(d.rows??[]).map(r=>({...r,dayId:d.dayId})));r=rows2.find(r=>/fly|pec/.test(r.exerciseId));
if(r){o=((await call('programSwapOptions',{weekId:v.weekId??v.week?.id,dayId:r.dayId,slotId:r.slotId}))?.options??[]).map(o=>o.exerciseId);console.log('swap after training',r.exerciseId,'->',o[0]);
console.log(' ',JSON.stringify(await call('swapProgramLift',{weekId:v.weekId??v.week?.id,dayId:r.dayId,slotId:r.slotId,exerciseId:o[0]})).slice(0,200));save('c7-swap-after');}
