// Export a narrow, versioned TSV parity fixture from actual web issuance,
// completed-set replay and reviewed recovery. Synthetic training data only.
// The JVM consumes exact web generation IDs; this is not a full JSON codec.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {issueWorkout,reduceWorkout,restoreWorkout} from '../../rewrite-engine/session-runtime.mjs';
import {captureWorkoutClock,reviewRestAlert,reconcileRestAlert,reviewWorkoutClockRecovery,timerIdentity,projectWorkoutDuration} from '../../rewrite-engine/workout-clock.mjs';
const out=process.argv[2];assert.ok(out,'fixture output path required');
const wall=Date.UTC(2026,11,4,15);
const sample=(elapsedMs,timebaseId='boot-a',wallMs=wall+elapsedMs)=>({elapsedMs,timebaseId,wallMs});
const cold=x=>JSON.parse(JSON.stringify(x));
const identity={slotId:'upper:curl',exerciseId:'db_curl',gymId:'gym',equipmentInstanceId:'db',attachmentId:'none'};
const target={kind:'working',load:35,reps:8,rir:2,unit:'lb',restSeconds:90,owner:'prescription'};
const issued=issueWorkout({workoutId:'portable-replay',planRevision:'1',issuedAt:wall,exercises:[{identity,unit:'lb',targets:[target,target,target]}]});
assert.equal(issued.status,'session_ready');
function apply(s,event){const result=reduceWorkout(s,{id:'event-'+s.revision,workoutId:s.workoutId,expectedRevision:s.revision,...event});assert.equal(result.status,'session_ready',JSON.stringify(result));const restored=restoreWorkout(cold(result.state));assert.equal(restored.status,'session_ready');assert.deepEqual(restored.state,result.state);return restored.state;}
const state=apply(issued.state,{type:'complete',at:wall+1000,rowId:issued.state.rows[0].id,actual:{load:35,reps:8,rir:2,unit:'lb'}});
const anchor=captureWorkoutClock(state,sample(1000)).anchor;
const alert=reviewRestAlert(state,anchor,sample(1000)).alert;
assert.equal(alert.deadlineElapsedMs,91000);
const intent=(a,at)=>a?[a.id,a.timebaseId,at,a.deadlineElapsedMs-at]:null;
const current=intent(alert,1000);
const rows=[];
const none='-';
const encode=i=>i??[none,none,none,none];
function add(name,s,a,now,cur,ret,retWire,ack,expected){
  const review=cold(reviewRestAlert(s,a,now)),d=reconcileRestAlert(review,retWire,ack);
  const decision=[d.cancelAlertId,d.schedule?.id??null,d.dueAlert?.id??null];
  assert.deepEqual(decision,expected,name);
  const row=[name,...encode(cur),...encode(ret),ack??none,now.timebaseId,now.elapsedMs,...decision.map(v=>v??none)];
  assert.ok(row.every(v=>!/[\t\r\n]/.test(String(v))));
  rows.push(row.join('\t'));
}
const id=alert.id;
add('pending',state,anchor,sample(31000),current,null,null,null,[null,id,null]);
add('retained',state,anchor,sample(31000),current,current,alert,null,[null,null,null]);
add('wall-rollback',state,anchor,sample(31000,'boot-a',wall-3600000),current,null,null,null,[null,id,null]);
add('boundary-due',state,anchor,sample(91000),current,current,alert,null,[null,null,id]);
add('late-acknowledged',state,anchor,sample(95000),current,current,alert,id,[null,null,null]);
add('reboot',state,anchor,sample(1,'boot-b',wall+120000),current,current,alert,null,[id,null,null]);
add('monotonic-rollback',state,anchor,sample(999),current,current,alert,null,[id,null,null]);
add('corrupt-retained',state,anchor,sample(31000),current,[id,'boot-a',1000,90001],{...alert,deadlineElapsedMs:91001},null,[id,id,null]);
const durationPaused=apply(state,{type:'pause_workout_duration',at:wall+31000});
const durationAnchor=captureWorkoutClock(durationPaused,sample(31000)).anchor;
const reanchored=reviewRestAlert(durationPaused,durationAnchor,sample(31000)).alert;
assert.deepEqual(reanchored,alert);
add('reanchored-retained',durationPaused,durationAnchor,sample(32000),intent(reanchored,31000),current,alert,null,[null,null,null]);
add('reanchored-due',durationPaused,durationAnchor,sample(91000),intent(reanchored,31000),current,alert,null,[null,null,id]);
const paused=apply(state,{type:'control_rest',at:wall+31000,expectedTimerIdentity:timerIdentity(state),control:'pause'});
const pausedAnchor=captureWorkoutClock(paused,sample(31000)).anchor;
add('paused',paused,pausedAnchor,sample(32000),null,current,alert,null,[id,null,null]);
const boot=sample(1,'boot-b',wall+120000);
const recovery=reviewWorkoutClockRecovery(state,anchor,boot,'restart_remaining');
const recovered=apply(state,{type:'recover_clock',at:recovery.at,recovery,approved:true});
const recoveredAnchor=captureWorkoutClock(recovered,boot).anchor;
const newAlert=reviewRestAlert(recovered,recoveredAnchor,boot).alert;
assert.notEqual(newAlert.id,id);assert.equal(newAlert.deadlineElapsedMs,90001);
const replacement=intent(newAlert,1);
add('reviewed-recovery',recovered,recoveredAnchor,boot,replacement,current,alert,id,[id,newAlert.id,null]);
add('recovered-due',recovered,recoveredAnchor,sample(90001,'boot-b',wall+210000),replacement,replacement,newAlert,id,[null,null,newAlert.id]);
assert.deepEqual(state.rows[0],recovered.rows[0]);
writeFileSync(out,['iron-rest-replay-tsv-v1',...rows].join('\n')+'\n');
console.log('IRON_WEB_SHARED_REST_REPLAY '+rows.length+'/'+rows.length);

const durationOut=process.argv[3];assert.ok(durationOut);
const durationRows=[];
function durationCase(name,s,now,expected){
  assert.deepEqual(projectWorkoutDuration(s,now),expected,name);
  const fields=[name,s.issuedAt,now,...(expected?[expected.durationMs,expected.durationPaused,expected.durationIncomplete]:['-','-','-']),
      s.events.map(e=>e.type+':'+e.at).join(',')];
  durationRows.push(fields.join('\t'));
}
const dur=(durationMs,durationPaused=false,durationIncomplete=false)=>({durationMs,durationPaused,durationIncomplete});
durationCase('empty',issued.state,wall+500,dur(500));
durationCase('running',state,wall+31000,dur(31000));
durationCase('paused',durationPaused,wall+51000,dur(31000,true));
const resumed=apply(durationPaused,{type:'resume_workout_duration',at:wall+61000});
durationCase('resumed',resumed,wall+71000,dur(41000));
durationCase('recovery-gap',recovered,wall+130000,dur(11000,false,true));
const pausedBoot=reviewWorkoutClockRecovery(durationPaused,durationAnchor,boot,'restart_remaining');
const recoveredPaused=apply(durationPaused,{type:'recover_clock',at:pausedBoot.at,recovery:pausedBoot,approved:true});
durationCase('paused-recovery',recoveredPaused,wall+130000,dur(31000,true,false));
const reset=apply(recovered,{type:'reset_workout_duration',at:wall+130000});
durationCase('reset-incomplete',reset,wall+140000,dur(10000));
const resetPaused=apply(durationPaused,{type:'reset_workout_duration',at:wall+41000});
durationCase('reset-paused',resetPaused,wall+51000,dur(0,true));
let done=recovered;
for(const row of done.rows.filter(r=>r.status==='pending'))done=apply(done,{type:'complete',at:done.lastEventAt+100000,rowId:row.id,actual:{load:35,reps:8,rir:2,unit:'lb'}});
done=apply(done,{type:'finish',at:done.lastEventAt+1000});
durationCase('finished',done,done.lastEventAt+60000,dur(202000,false,true));
durationCase('nonmonotonic',{...state,events:[...state.events,{type:'complete',at:wall}]},wall+10000,null);
durationCase('duplicate-pause',{...durationPaused,events:[...durationPaused.events,{type:'pause_workout_duration',at:wall+32000}]},wall+33000,null);
durationCase('resume-without-pause',{...state,events:[...state.events,{type:'resume_workout_duration',at:wall+2000}]},wall+3000,null);
writeFileSync(durationOut,['iron-duration-replay-tsv-v1',...durationRows].join('\n')+'\n');
console.log('IRON_WEB_SHARED_DURATION_REPLAY '+durationRows.length+'/'+durationRows.length);

const envelopeOut=process.argv[4];assert.ok(envelopeOut);
const envelopeRows=[];
function envelopeCase(name,s,expected,webRefusal=false){
  const replay=restoreWorkout(cold(s));
  if(expected==='ready'){assert.equal(replay.status,'session_ready',name);assert.deepEqual(replay.state,s);}
  if(webRefusal)assert.equal(replay.status,'session_unresolved',name);
  const events=s.events.map(e=>[e.id,e.type,e.workoutId,e.expectedRevision,e.at].join('|')).join(';');
  envelopeRows.push([name,s.workoutId,s.issuedAt,s.revision,s.lastEventAt,s.status,s.lastEventAt,expected,events].join('\t'));
}
envelopeCase('issued',issued.state,'ready');
envelopeCase('completed',state,'ready');
envelopeCase('paused',durationPaused,'ready');
envelopeCase('recovered',recovered,'ready');
envelopeCase('finished',done,'ready');
const first=state.events[0];
function append(s,e){return {...s,events:[...s.events,e],revision:s.revision+1,lastEventAt:e.at};}
envelopeCase('duplicate',append(state,first),'DUPLICATE_REPLAY_EVENT',true);
envelopeCase('stale-revision',append(state,{...first,id:'stale',at:state.lastEventAt+1}),'STALE_SESSION_REVISION',true);
envelopeCase('wrong-workout',{...state,events:[{...first,workoutId:'other'}]},'INVALID_SESSION_EVENT',true);
envelopeCase('rollback',append(state,{...first,id:'rollback',expectedRevision:state.revision,at:wall}),'INVALID_EVENT_TIME_OR_LIMIT',true);
envelopeCase('post-finish',append(done,{id:'after',type:'pause_workout_duration',workoutId:done.workoutId,expectedRevision:done.revision,at:done.lastEventAt+1}),'WORKOUT_ALREADY_FINISHED',true);
envelopeCase('revision-mismatch',{...state,revision:state.revision+1},'RESTORED_PROJECTION_MISMATCH',true);
// The web reconstructs these derived fields rather than trusting them. The
// native preflight conservatively refuses a mismatching saved projection.
envelopeCase('last-event-mismatch',{...state,lastEventAt:state.lastEventAt+1},'RESTORED_PROJECTION_MISMATCH');
envelopeCase('status-mismatch',{...state,status:'finished'},'RESTORED_PROJECTION_MISMATCH');
envelopeCase('unsupported',{...state,events:[{...first,type:'unrecognized-native-event'}]},'UNSUPPORTED_REPLAY_EVENT',true);
writeFileSync(envelopeOut,['iron-replay-envelope-tsv-v1',...envelopeRows].join('\n')+'\n');
console.log('IRON_WEB_SHARED_REPLAY_ENVELOPE '+envelopeRows.length+'/'+envelopeRows.length);
