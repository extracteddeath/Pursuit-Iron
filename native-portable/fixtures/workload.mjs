import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {EQUIPMENT_PRESETS} from '../../ui-next/models/builder-draft.mjs';
import {catalogExerciseEligible} from '../../rewrite-engine/catalog-contract.mjs';
import {DEFAULT_BUILDER_EQUIPMENT,BUILDER_EQUIPMENT,normalizeBuilderChoices,editBuilderTopology} from '../../rewrite-engine/browser-builder-choices.mjs';
import {EXERCISES as catalog} from '../../modules/next-engine/exercise-db.js';
import {compileAutomaticIntent,planAutomaticCycle} from '../../rewrite-engine/automatic-intent.mjs';
import {compileCyclePolicy} from '../../rewrite-engine/phase-policy.mjs';
import {catalogWeekContract} from '../../rewrite-engine/catalog-contract.mjs';
import {constructWeek} from '../../rewrite-engine/construct-week.mjs';
import {placeLifts,defaultLift} from '../../ui-next/models/strength-lifts.mjs';
const choices=editBuilderTopology({
    name:'Balance',operation:'create_continuous',preset:'auto_coach',goal:'manual',experience:'advanced',
    volumeApproach:'balanced',minutes:90,barbellCap:2,equipment:[...BUILDER_EQUIPMENT],
    musclePriorities:{chest:'high',biceps:'high',triceps:'high',forearms:'high',traps:'high'},
    allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:true,includeWarmups:true,
    automaticPairing:'none',strengthStyle:'top_backoff',split:null,count:5,
    phases:[{phase:'mixed_accumulation',weeks:6}],anchors:[],excludedExerciseIds:[]
},'ulppl',5);
// Pinned to the set/time balance replayed by WeeklyBalance.kt. New Builder
// plans also carry visitBalance (session exercise budget, construct-week),
// which Kotlin does not model yet; saved plans without it construct as here.
const input=q=>{const {visitBalance,...pinned}=normalizeBuilderChoices(q).input;return {...pinned,catalog};};
const weeks=q=>planAutomaticCycle(input(q),{allowConstrainedReview:true}).proposal.weeks;
const sets=w=>w.sessions.map(s=>s.exercises.reduce((n,e)=>n+e.sets,0));
const totals=w=>w.sessions.flatMap(s=>s.exercises).reduce((m,e)=>{m[e.exerciseId]=(m[e.exerciseId]??0)+e.sets;return m},{});
export function exportWorkload(file){
 const before=weeks(choices),q={...choices,spreadSessions:true,forearmsOnLower:true},after=weeks(q);
 assert.deepEqual(sets(before[0]),[31,23,16,27,20]);
 assert.deepEqual(sets(after[0]),[24,24,20,25,24]);
 const lines=[];
 const plan=compileCyclePolicy(compileAutomaticIntent(input(q),{focusedChestPhaseExperiment:true}).contract).contract;
 for(const [i,w] of after.entries()){
  assert.equal(w.audit.status,'pass');
  if(!i)assert.deepEqual(totals(w),totals(before[i]))
  assert.deepEqual(w.audit.ledgers,before[i].audit.ledgers);
  assert(Math.max(...sets(w))<Math.max(...sets(before[i])));
  const c=catalogWeekContract({...plan,...plan.blocks[0].weeks[i]}).contract;
  const bare=constructWeek({...c,days:c.days.map(d=>({...d,balanceWorkload:false}))}).proposal;
  const actual=constructWeek(c).proposal;
  const lookup=rows=>new Map(rows.map(r=>[r.optionId,r.sets]));
  const start=lookup(bare.rows),end=lookup(actual.rows);
  if(!i)assert.deepEqual(end,new Map(w.sessions.flatMap(s=>s.exercises.map(e=>[e.slotId,e.sets]))));
  lines.push(['W',i]);
  for(const d of c.days)lines.push(['D',d.id,d.overheadSeconds,d.maximumSeconds,d.minVisits??0,d.maxVisits,d.maxBarbellVisits]);
  for(const o of c.options)lines.push(['O',o.id,o.dayId,o.exerciseId,o.minimumVisitSets,o.maximumSets,o.setupSeconds,o.activeSeconds,o.restSeconds,+o.barbell,o.exclusiveGroup??'-',+(!!o.requiredSets||!!o.balanceProtected),JSON.stringify([o.balanceContext,Object.entries(o.credits).sort()]),start.get(o.id)??0,end.get(o.id)??0]);
 }
 const upperOnly=weeks({...q,forearmsOnLower:false});
 assert(upperOnly.every(w=>w.sessions.filter(s=>['lower','legs'].includes(s.intent)).every(s=>s.exercises.every(e=>!['cable-wrist-curl','cable-radial-dev'].includes(e.exerciseId)))));
 const lifts=Object.fromEntries(['bench','squat','deadlift'].map((k,i)=>[k,{...defaultLift(),on:true,n:i?1:2}]));
 const anchors=placeLifts('ulppl',5,lifts).anchors;
 assert.deepEqual(anchors.map(a=>a.dayId),['d1','d3','d2','d5']);
 const anchored=weeks({...q,anchors,minutes:75,barbellCap:1,volumeApproach:'high_volume',allowBodyweight:false,musclePriorities:{chest:'high',biceps:'high',triceps:'high',forearms:'high'}});
 assert(anchored.every(w=>w.audit.status==='pass'&&anchors.every(a=>w.sessions.find(s=>s.dayId===a.dayId).exercises.some(e=>e.exerciseId===a.exerciseId&&e.sets===a.sets))));
 const fixed={...q,operation:'create_program',preset:undefined,goal:undefined,musclePriorities:{},phases:[{phase:'hypertrophy_accumulation',weeks:6}]};
 for(let minutes=20;minutes<=240;minutes+=5){
  assert(input({...fixed,minutes}).days.every(d=>d.maximumSeconds===minutes*60));
 }
 const compact=weeks({...fixed,minutes:20});
 assert(compact.every(w=>w.audit.days.every(d=>d.seconds<=1200)));
 const cycle=weeks({...fixed,operation:'create_cycle',musclePriorities:q.musclePriorities,minutes:75,volumeApproach:'high_volume',
  anchors,barbellCap:1,allowSupersets:false,allowBodyweight:false,phases:[{phase:'hypertrophy_accumulation',weeks:5},{phase:'strength_accumulation',weeks:4},{phase:'peak',weeks:2}]});
 assert.equal(cycle.length,11);assert.equal(cycle.at(-1).phase,'peak');
 for(const w of cycle){
  assert.equal(w.audit.status,'pass');
  assert(w.audit.days.every(d=>d.seconds<=4500));
  for(const day of w.sessions){
   const lifts=day.exercises.map(e=>catalog.find(x=>x.id===e.exerciseId));
   assert(lifts.filter(e=>e.flags.barbell).length<=1);
   assert(!lifts.some(e=>e.flags.bodyweight||e.equipment.includes('bodyweight')));
   assert(!day.exercises.some(e=>e.superset||e.pairId));
  }
 }
 console.log('IRON_WEB_REVIEW 45 caps, 20-minute plan and constrained 11-week cycle passed');
 const stock=EQUIPMENT_PRESETS.full.list;
 assert(!DEFAULT_BUILDER_EQUIPMENT.includes('bands')&&!stock.includes('bands')&&BUILDER_EQUIPMENT.includes('bands'));
 const band=catalog.find(e=>e.id==='band_lateral_raise');
 assert(!catalogExerciseEligible(band,new Set(stock),true,new Set()));
 assert(catalogExerciseEligible(band,new Set([...stock,'bands']),true,new Set()));
 const clean=weeks({...q,equipment:stock,allowBodyweight:false,allowSupersets:false,barbellCap:1,minutes:75,volumeApproach:'high_volume',anchors,
    operation:'create_cycle',goal:undefined,preset:undefined,phases:[{phase:'hypertrophy_accumulation',weeks:5},{phase:'strength_accumulation',weeks:4},{phase:'peak',weeks:2}]});
 assert.equal(clean.length,11);
 for(const w of clean) for(const day of w.sessions)for(const e of day.exercises){
    const ex=catalog.find(x=>x.id===e.exerciseId);
    assert(catalogExerciseEligible(ex,new Set(stock),false,new Set()));
    assert(!ex.equipment.includes('bands'));
 }
 // Select a real baseline accessory to exclude, reproducibly and without changing the baseline.
 const seed=1729;
 const candidates=[...new Set(clean[0].sessions.flatMap(day=>day.exercises)
    .filter(e=>!anchors.some(a=>a.exerciseId===e.exerciseId)).map(e=>e.exerciseId))].sort();
 const excluded=candidates[seed%candidates.length];
 const phases=[{phase:'strength_accumulation',weeks:2,strengthStyle:'straight_curve'},
    {phase:'peak',weeks:2,strengthStyle:'top_backoff'}];
 const cap=75;
 const reviewed=weeks({...fixed,operation:'create_cycle',equipment:stock,excludedExerciseIds:[excluded],
    allowBodyweight:false,allowSupersets:false,barbellCap:1,minutes:cap,anchors,phases});
 assert.equal(reviewed.length,4);
 const records=[['CONFIG',seed,cap,excluded,stock.join(',')]];
 for(const [index,week] of reviewed.entries()){
    const phase=phases[Math.floor(index/2)];
    assert.equal(week.phase,phase.phase);
    assert.equal(week.audit.status,'pass');
    assert.equal(week.sessions.length,5);
    const ledger=week.audit.ledgers.filter(row=>row.id.startsWith('direct.'));
    records.push(['WEEK',index+1,ledger.map(row=>row.id+'='+row.actual).join(',')]);
    for(const session of week.sessions){
       const seconds=week.audit.days.find(d=>d.dayId===session.dayId).seconds;
       assert(seconds>0 && seconds<=cap*60);
       // Find an actual saved-stock change that invalidates at least one reviewed slot.
       // Prefer removing exactly one item; a singleton fallback handles alternative-rich rosters.
       const sessionCatalog=session.exercises.map(e=>catalog.find(x=>x.id===e.exerciseId));
       const alternatives=[...stock.map(removed=>stock.filter(item=>item!==removed)),...stock.map(item=>[item])];
       const incompatible=alternatives.find(gear=>gear.length>0 && sessionCatalog.some(ex=>
          !catalogExerciseEligible(ex,new Set(gear),false,new Set([excluded]))));
       assert(incompatible,'No reproducible incompatible stock for '+session.dayId);
       records.push(['DAY',index+1,week.phase,session.dayId,seconds,incompatible.join(',')]);
       for(const e of session.exercises){
          const ex=catalog.find(x=>x.id===e.exerciseId);
          assert(catalogExerciseEligible(ex,new Set(stock),false,new Set([excluded])));
          const style=e.prescription.strengthScheme?.kind??(e.prescription.straightCurve?'straight_curve':'none');
          if(e.exerciseId==='barbell_bench' && session.dayId==='d1')assert.equal(style,phase.strengthStyle);
          records.push(['ROW',e.exerciseId,e.sets,[ex.equipment,...(ex.equipmentAlternatives??[])].map(x=>x.join(',')).join('|'),
             +ex.flags.barbell,+ex.flags.bodyweight,style]);
       }
    }
 }
 writeFileSync(file+'.seeded',records.map(fields=>fields.join('\t')).join('\n')+'\n');
 console.log('IRON_GYM_WEB no automatic bands, explicit opt-in and 11 weeks of gym eligibility passed');
 // Compare real catalog setup alternatives through both Builder owners.
 const row=catalog.find(e=>e.id==='chest_supported_row');
 const setups=[row.equipment,...row.equipmentAlternatives];
 const cases=[row.equipment,row.equipmentAlternatives[0],['dumbbell']];
 const expected=cases.map(gear=>catalogExerciseEligible(row,new Set(gear),false,new Set()));
 assert.deepEqual(expected,[true,true,false]);
 writeFileSync(file+'.setups',cases.map((gear,i)=>[row.id,setups.map(s=>s.join(',')).join('|'),
    gear.join(','),String(expected[i])].join('\t')).join('\n')+'\n');
 writeFileSync(file,lines.map(l=>l.join('\t')).join('\n')+'\n');
 console.log('IRON_WEB_WORKLOAD',after.map(sets));
}
