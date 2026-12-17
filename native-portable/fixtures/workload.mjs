import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {BUILDER_EQUIPMENT,normalizeBuilderChoices,editBuilderTopology} from '../../rewrite-engine/browser-builder-choices.mjs';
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
const input=q=>({...normalizeBuilderChoices(q).input,catalog});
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
 writeFileSync(file,lines.map(l=>l.join('\t')).join('\n')+'\n');
 console.log('IRON_WEB_WORKLOAD',after.map(sets));
}
