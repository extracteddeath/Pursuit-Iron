// Export a narrow, versioned TSV parity fixture from actual web issuance,
// completed-set replay and reviewed recovery. Synthetic training data only.
// The JVM consumes exact web generation IDs; this is not a full JSON codec.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {issueWorkout,reduceWorkout,restoreWorkout,workoutReceipts} from '../../rewrite-engine/session-runtime.mjs';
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

const setOut=process.argv[5];assert.ok(setOut);
const setRows=[];
const enc=v=>encodeURIComponent(v).replaceAll('~','%7E');
const opt=v=>v==null?'~':enc(v);
const act=a=>a==null?'~':[Math.round(a.load*100),a.reps,a.rir??'~',enc(a.unit),opt(a.rirSource)].join(',');
const recoveryWire=e=>e.recovery?[enc(e.recovery.status),enc(e.recovery.policyVersion),enc(e.recovery.workoutId),
  e.recovery.revision,e.recovery.previousEventAt,e.recovery.at,opt(e.recovery.timerIdentity),e.recovery.remainingMs,
  e.recovery.measuredElapsedTime,enc(e.recovery.reason),enc(e.recovery.choice),e.recovery.sample.wallMs,e.approved===true].join(','):'~';
const issueRows=issued.state.rows.map(r=>[enc(r.id),enc(r.issuedTarget.unit),enc(r.identity.slotId),r.position,Math.round(r.issuedTarget.load*100),r.issuedTarget.reps,r.issuedTarget.rir??'~',r.issuedTarget.restSeconds].join('|')).join(';');
function setCase(name,s,expected='ready'){
  if(expected==='ready'){const r=restoreWorkout(cold(s));assert.equal(r.status,'session_ready',name);assert.deepEqual(r.state,s);}
  const eventWire=s.events.map(e=>[enc(e.id),enc(e.type),enc(e.workoutId),e.expectedRevision,e.at,opt(e.rowId),act(e.actual),act(e.before),opt(e.undoCorrectionId),opt(e.sourceRowId),e.startedAt??'~',e.expectedDeadline??'~',e.remainingSeconds??'~',opt(e.expectedTimerIdentity),opt(e.control),recoveryWire(e)].join('|')).join(';');
  const rowWire=expected==='ready'?s.rows.map(r=>[enc(r.id),r.status,act(r.actual),r.completedAt??'~'].join('|')).join(';'):'';
  const timerWire=expected==='ready'&&s.timer?[enc(s.timer.sourceRowId),s.timer.startedAt,s.timer.deadline,s.timer.control?.maximumMs??'~',s.timer.control?.pausedRemainingMs??'~',s.timer.control?.revision??'~'].join('|'):'~';
  let receiptWire='';
  if(expected==='ready'&&s.status==='finished'){
    const receipt=workoutReceipts(s);assert.equal(receipt.status,'receipts_ready');
    receiptWire=receipt.receipts.map(r=>[enc(r.identity.slotId),enc(r.unit),r.sessionRevision,r.completedAt,
        r.sets.map(x=>[x.position,x.status,x.load==null?'~':Math.round(x.load*100),x.reps??'~',x.rir??'~'].join(',')).join(':')].join('|')).join(';');
  }
  setRows.push([name,enc(s.workoutId),s.issuedAt,s.revision,s.lastEventAt,s.status,issueRows,eventWire,expected,rowWire,timerWire,receiptWire].join('\t'));
}
function setApply(s,type,rowId,extra={}){return apply(s,{type,at:s.lastEventAt+1000,...(rowId?{rowId}:{}),...extra});}
function setRefuse(name,s,type,rowId,expected,extra={}){
  const e={id:'invalid-'+name,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...(rowId?{rowId}:{}),...extra};
  const r=reduceWorkout(s,e);assert.equal(r.status,'session_unresolved',name);assert.equal(r.reason,expected,name);
  setCase(name,{...s,status:type==='finish'?'finished':s.status,revision:s.revision+1,lastEventAt:e.at,events:[...s.events,e]},expected);
}
const [r1,r2,r3]=issued.state.rows.map(r=>r.id);
const a1={load:37.5,reps:9,rir:1,unit:'lb',rirSource:'reported'};
const a2={load:40,reps:7,rir:null,unit:'lb'};
setCase('issued',issued.state);setCase('completed',state);
const edited=setApply(state,'edit_actual',r1,{actual:a1});setCase('edited',edited);
const skipped=setApply(edited,'skip',r2);setCase('skipped',skipped);
const undoSkip=setApply(skipped,'undo',r2);setCase('undo-skip',undoSkip);
const undoComplete=setApply(undoSkip,'undo',r1);setCase('undo-complete',undoComplete);
const recompleted=setApply(undoComplete,'complete',r1,{actual:a2});setCase('recompleted',recompleted);
let finished=setApply(recompleted,'skip',r2);finished=setApply(finished,'complete',r3,{actual:a1});finished=setApply(finished,'finish');setCase('finished',finished);
const corrected=setApply(finished,'correct_finished_actual',r1,{before:a2,actual:a1});setCase('corrected',corrected);
const undoneCorrection=setApply(corrected,'correct_finished_actual',r1,{before:a1,actual:a2,undoCorrectionId:corrected.events.at(-1).id});setCase('undo-correction',undoneCorrection);
assert.equal(undoneCorrection.rows[0].completedAt,finished.rows[0].completedAt);assert.deepEqual(undoneCorrection.rows,finished.rows);
setRefuse('wrong-unit',issued.state,'complete',r1,'INVALID_COMPLETION',{actual:{...a1,unit:'kg'}});
setRefuse('invalid-effort',issued.state,'complete',r1,'INVALID_COMPLETION',{actual:{...a1,rir:null}});
setRefuse('duplicate-completion',state,'complete',r1,'INVALID_COMPLETION',{actual:a1});
setRefuse('undo-pending',state,'undo',r2,'INVALID_UNDO');
setRefuse('edit-pending',state,'edit_actual',r2,'INVALID_ACTUAL_EDIT',{actual:a1});
setRefuse('premature-finish',state,'finish',null,'PENDING_ROWS_REQUIRE_RESOLUTION');
setRefuse('stale-correction',finished,'correct_finished_actual',r1,'STALE_OR_INVALID_HISTORY_CORRECTION',{before:a1,actual:a1});
setRefuse('wrong-undo-correction',corrected,'correct_finished_actual',r1,'HISTORY_UNDO_REQUIRES_LATEST_CORRECTION',{before:a1,actual:a2,undoCorrectionId:'wrong'});
setRefuse('unchanged-correction',finished,'correct_finished_actual',r1,'HISTORY_CORRECTION_UNCHANGED',{before:a2,actual:a2});
let allSkipped=issued.state;for(const id of [r1,r2,r3])allSkipped=setApply(allSkipped,'skip',id);
setRefuse('all-skipped',allSkipped,'finish',null,'NO_COMPLETED_WORK');
const second=setApply(state,'complete',r2,{actual:a1});setCase('second-completion',second);
const undoNonSource=setApply(second,'undo',r1);setCase('undo-non-source',undoNonSource);
const undoSource=setApply(second,'undo',r2);setCase('undo-source',undoSource);
const binding=s=>({sourceRowId:s.timer.sourceRowId,startedAt:s.timer.startedAt,expectedDeadline:s.timer.deadline});
const adjusted=setApply(second,'adjust_rest',null,{...binding(second),remainingSeconds:45});setCase('adjust-rest',adjusted);
setRefuse('stale-adjust',adjusted,'adjust_rest',null,'STALE_REST_TIMER',{...binding(second),remainingSeconds:30});
const dismissed=setApply(adjusted,'dismiss_rest',null,binding(adjusted));setCase('dismiss-rest',dismissed);
setRefuse('stale-dismiss',adjusted,'dismiss_rest',null,'STALE_REST_SOURCE',binding(second));
const zero=setApply(adjusted,'adjust_rest',null,{...binding(adjusted),remainingSeconds:0});setCase('zero-adjust',zero);
const ctl=(s,control)=>setApply(s,'control_rest',null,{expectedTimerIdentity:timerIdentity(s),control});
const controlPause=ctl(adjusted,'pause');setCase('controlled-pause',controlPause);
const controlResume=ctl(controlPause,'resume');setCase('controlled-resume',controlResume);
const controlRestart=ctl(controlPause,'restart');setCase('controlled-restart',controlRestart);
const controlAdjust=setApply(controlRestart,'adjust_rest',null,{...binding(controlRestart),expectedTimerIdentity:timerIdentity(controlRestart),remainingSeconds:120});setCase('controlled-adjust',controlAdjust);
const controlDismiss=setApply(controlAdjust,'dismiss_rest',null,{...binding(controlAdjust),expectedTimerIdentity:timerIdentity(controlAdjust)});setCase('controlled-dismiss',controlDismiss);
setRefuse('stale-control',controlPause,'control_rest',null,'STALE_REST_TIMER',{expectedTimerIdentity:timerIdentity(adjusted),control:'resume'});
setRefuse('double-pause',controlPause,'control_rest',null,'REST_CONTROL_STATE_CHANGED',{expectedTimerIdentity:timerIdentity(controlPause),control:'pause'});
setRefuse('resume-running',controlResume,'control_rest',null,'REST_CONTROL_STATE_CHANGED',{expectedTimerIdentity:timerIdentity(controlResume),control:'resume'});
setRefuse('controlled-stale-adjust',controlPause,'adjust_rest',null,'STALE_REST_TIMER',{...binding(controlPause),remainingSeconds:30});
setCase('recovered-running',recovered);
const pausedSample=sample(controlPause.lastEventAt-wall);
const pausedRecovery=reviewWorkoutClockRecovery(controlPause,captureWorkoutClock(controlPause,pausedSample).anchor,boot,'restart_remaining');
const recoveredControl=apply(controlPause,{type:'recover_clock',at:pausedRecovery.at,recovery:pausedRecovery,approved:true});setCase('recovered-paused',recoveredControl);
const dismissRecovery=reviewWorkoutClockRecovery(state,anchor,boot,'dismiss_countdown');
const recoveredDismiss=apply(state,{type:'recover_clock',at:dismissRecovery.at,recovery:dismissRecovery,approved:true});setCase('recovery-dismiss',recoveredDismiss);
setRefuse('recovery-forged',state,'recover_clock',null,'INVALID_CLOCK_RECOVERY_EVENT',{at:recovery.at,recovery:{...recovery,remainingMs:recovery.remainingMs+1},approved:true});
writeFileSync(setOut,['iron-ordinary-set-replay-tsv-v3',...setRows].join('\n')+'\n');
console.log('IRON_WEB_SHARED_ORDINARY_SET_REPLAY '+setRows.length+'/'+setRows.length);

const pairOut=process.argv[6];assert.ok(pairOut);
const {compilePairSchedule}=await import('../../rewrite-engine/pair-policy.mjs');
const pairRows=[];
const pairActual={load:50,reps:10,rir:2,unit:'lb'};
function pairStart(kind,counts=[3,3,3]){
  const ex=(slotId,count)=>({identity:{slotId,exerciseId:slotId,gymId:'gym',equipmentInstanceId:slotId,attachmentId:'none'},
    unit:'lb',role:'hypertrophy_isolation',activeSeconds:35,targets:Array.from({length:count},()=>({kind:'working',...pairActual,owner:'prescription',restSeconds:90}))});
  const input={workoutId:'pair-'+kind,planRevision:'1',issuedAt:1000,allowSupersets:kind==='superset',
    exercises:['curl','extension','calf'].map((id,i)=>ex(id,counts[i])),
    executionGroups:[{id:'pair',kind,optionIds:['curl','extension'],schedule:kind==='superset'?
      compilePairSchedule({activeSeconds:35,restSeconds:90},{activeSeconds:35,restSeconds:90},counts[0],10):null}]};
  const q=issueWorkout(input);assert.equal(q.status,'session_ready',JSON.stringify(q));return q.state;
}
function pairCase(name,original,s,expected='ready'){
  if(expected==='ready'){const q=restoreWorkout(cold(s));assert.equal(q.status,'session_ready',name);assert.deepEqual(q.state,s);}
  const issuedWire=original.rows.map(r=>[enc(r.id),r.issuedTarget.unit,enc(r.identity.slotId),r.position,r.issuedTarget.restSeconds,original.issuance.exercises.find(e=>e.identity.slotId===r.identity.slotId).activeSeconds??'~',original.issuance.exercises.find(e=>e.identity.slotId===r.identity.slotId).role==='hypertrophy_isolation'].join('|')).join(';');
  const g=original.executionGroups[0],groupWire=g?[g.id,g.kind,...g.optionIds,g.schedule?.transitionSeconds??'~'].join('|'):'~';
  const eventWire=s.events.map(e=>[e.id,e.type,e.expectedRevision,e.at,opt(e.rowId),recoveryWire(e),e.sequenceChange?[enc(e.sequenceChange.action),enc(e.sequenceChange.slotId),e.approved===true,opt(e.sequenceChange.groupId),opt(e.sequenceChange.kind),opt(e.sequenceChange.sourceEventId)].join(','):'~'].join('|')).join(';');
  const timer=expected==='ready'&&s.timer?[enc(s.timer.sourceRowId),s.timer.startedAt,s.timer.deadline,opt(s.timer.executionGroupId),opt(s.timer.nextRowId)].join('|'):'~';
  pairRows.push([name,s.workoutId,s.issuedAt,s.revision,s.lastEventAt,s.status,issuedWire,groupWire,eventWire,expected,s.rows.map(r=>r.status).join(','),timer,original.issuance.allowSupersets===true,
    s.executionGroups.map(g=>[g.id,g.kind,...g.optionIds,...g.rowIds].map(enc).join('|')).join(';')||'~'].join('\t'));
}
function pairApply(s,type,i,at=s.lastEventAt+1000){return apply(s,{type,at,rowId:s.rows[i].id,...(type==='complete'?{actual:pairActual}:{})});}
function pairRefuse(name,original,s,type,i,reason){
  const e={id:'bad-'+name,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,rowId:s.rows[i].id,...(type==='complete'?{actual:pairActual}:{})};
  const q=reduceWorkout(s,e);assert.equal(q.status,'session_unresolved');assert.equal(q.reason,reason,name);
  pairCase(name,original,{...s,revision:s.revision+1,lastEventAt:e.at,events:[...s.events,e]},reason);
}
const alt=pairStart('superset');pairCase('alternating-start',alt,alt);
const pa=pairApply(alt,'complete',0,10000);pairCase('alternating-a',alt,pa);
const pb=pairApply(pa,'complete',3,55000);pairCase('alternating-b',alt,pb);
pairCase('alternating-next-a',alt,pairApply(pb,'complete',1,135000));
pairCase('alternating-skip',alt,pairApply(pa,'skip',3,20000));
pairRefuse('alternating-wrong-order',alt,pa,'complete',1,'EXECUTION_GROUP_ORDER_REQUIRED');
pairRefuse('alternating-outside',alt,pa,'complete',6,'EXECUTION_GROUP_ORDER_REQUIRED');
pairRefuse('alternating-wrong-undo',alt,pb,'undo',0,'EXECUTION_GROUP_UNDO_REQUIRES_REVERSE_ORDER');
pairCase('alternating-undo',alt,pairApply(pb,'undo',3));
const seq=pairStart('ordered_sequence',[2,3,2]);pairCase('sequence-start',seq,seq);
const sa=pairApply(seq,'complete',0,10000);pairCase('sequence-a',seq,sa);
const sb=pairApply(sa,'complete',1,110000);pairCase('sequence-unequal',seq,sb);
pairRefuse('sequence-wrong-order',seq,sa,'complete',2,'EXECUTION_GROUP_ORDER_REQUIRED');
pairCase('sequence-cross',seq,pairApply(sb,'complete',2,210000));
function pairRecovery(s,choice='restart_remaining'){
  const oldSample={wallMs:s.lastEventAt,elapsedMs:s.lastEventAt,timebaseId:'pair-boot-a'};
  const newSample={wallMs:600000,elapsedMs:1000,timebaseId:'pair-boot-b'};
  const a=captureWorkoutClock(s,oldSample).anchor;
  return reviewWorkoutClockRecovery(s,a,newSample,choice);
}
const altReview=pairRecovery(pa);
assert.equal(altReview.status,'workout_clock_recovery_review');
const altRecovered=apply(pa,{type:'recover_clock',at:altReview.at,recovery:altReview,approved:true});
pairCase('alternating-recovery',alt,altRecovered);
const recoverySkip=pairApply(altRecovered,'skip',3,altReview.at+1000);
assert.equal(recoverySkip.timer.deadline-(altReview.at+1000),89000);
pairCase('alternating-recovery-skip',alt,recoverySkip);
pairCase('alternating-recovery-complete',alt,pairApply(altRecovered,'complete',3,altReview.at+45000));
pairCase('alternating-recovery-undo',alt,pairApply(recoverySkip,'undo',3,altReview.at+2000));
const seqReview=pairRecovery(sb);
const seqRecovered=apply(sb,{type:'recover_clock',at:seqReview.at,recovery:seqReview,approved:true});
pairCase('sequence-recovery',seq,seqRecovered);
pairCase('sequence-recovery-cross',seq,pairApply(seqRecovered,'complete',2,seqReview.at+100000));
assert.equal(pairRecovery(pa,'dismiss_countdown').reason,'PENDING_GROUP_REST_REQUIRES_RESTART');
function refusedRecovery(name,recovery,reason){
  const e={id:'bad-'+name,type:'recover_clock',workoutId:pa.workoutId,expectedRevision:pa.revision,at:recovery.at,recovery,approved:true};
  const q=reduceWorkout(pa,e);assert.equal(q.status,'session_unresolved');assert.equal(q.reason,reason,name);
  pairCase(name,alt,{...pa,revision:pa.revision+1,lastEventAt:e.at,events:[...pa.events,e]},reason);
}
refusedRecovery('pair-recovery-dismiss-refused',{...altReview,choice:'dismiss_countdown'},'PENDING_GROUP_REST_REQUIRES_RESTART');
refusedRecovery('pair-recovery-forged-refused',{...altReview,remainingMs:altReview.remainingMs+1},'INVALID_CLOCK_RECOVERY_EVENT');
function livePairStart(counts,authorized=true){
  const ex=(slotId,count)=>({identity:{slotId,exerciseId:slotId,gymId:'gym',equipmentInstanceId:slotId,attachmentId:'none'},
    unit:'lb',role:'hypertrophy_isolation',activeSeconds:35,targets:Array.from({length:count},()=>({kind:'working',...pairActual,owner:'prescription',restSeconds:90}))});
  const q=issueWorkout({workoutId:'live-unequal-'+counts.join('-'),planRevision:'1',issuedAt:1000,allowSupersets:authorized,
    exercises:['curl','extension','calf'].map((id,i)=>ex(id,counts[i]))});
  assert.equal(q.status,'session_ready');return q.state;
}
function liveAdd(s){return apply(s,{type:'edit_live_sequence',at:s.lastEventAt+1000,approved:true,sequenceChange:{action:'add_superset',slotId:'curl'}});}
const longA=livePairStart([4,2,2]),la=liveAdd(longA);pairCase('live-a-long-add',longA,la);
assert.equal(la.executionGroups[0].schedule.kind,'unequal_live_v1');
const la1=pairApply(la,'complete',0,10000);pairCase('live-a-long-first',longA,la1);
let lat=pairApply(la1,'complete',4,55000);
lat=pairApply(lat,'complete',1,135000);lat=pairApply(lat,'complete',5,180000);
lat=pairApply(lat,'complete',2,260000);assert.equal(lat.timer.deadline-lat.lastEventAt,90000);
pairCase('live-a-long-tail',longA,lat);
pairCase('live-a-long-tail-skip',longA,pairApply(lat,'skip',3,lat.lastEventAt+1000));
pairCase('live-a-long-tail-undo',longA,pairApply(lat,'undo',2));
const lr=pairRecovery(lat);pairCase('live-a-long-recovered',longA,apply(lat,{type:'recover_clock',at:lr.at,recovery:lr,approved:true}));
const longB=livePairStart([2,4,2]),lb=liveAdd(longB);pairCase('live-b-long-add',longB,lb);
let lbt=pairApply(lb,'complete',0,10000);
lbt=pairApply(lbt,'complete',2,55000);lbt=pairApply(lbt,'complete',1,135000);lbt=pairApply(lbt,'complete',3,180000);
assert.equal(lbt.timer.deadline-lbt.lastEventAt,90000);pairCase('live-b-long-tail',longB,lbt);
lbt=pairApply(lbt,'complete',4,280000);lbt=pairApply(lbt,'complete',5,380000);pairCase('live-b-long-last',longB,lbt);
function liveAddRefused(name,original,s,approved,reason){
  const e={id:'bad-'+name,type:'edit_live_sequence',workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,
    approved,sequenceChange:{action:'add_superset',slotId:'curl'}};
  const q=reduceWorkout(s,e);assert.equal(q.status,'session_unresolved');assert.equal(q.reason,reason,name);
  pairCase(name,original,{...s,revision:s.revision+1,lastEventAt:e.at,events:[...s.events,e]},reason);
}
liveAddRefused('live-add-unapproved',longA,longA,false,'EXPLICIT_LIVE_SEQUENCE_APPROVAL_REQUIRED');
liveAddRefused('live-add-started-refused',longA,pairApply(longA,'complete',0),true,'LIVE_ORDER_PROTECTED_SLOT');
const unauthorized=livePairStart([4,2,2],false);
liveAddRefused('live-add-unauthorized',unauthorized,unauthorized,true,'LIVE_SUPERSETS_NOT_AUTHORIZED');
function editPair(s,sequenceChange){
  return apply(s,{type:'edit_live_sequence',at:s.lastEventAt+1000,approved:true,sequenceChange});
}
const convertPair=(s,kind)=>({action:'convert',slotId:'extension',groupId:s.executionGroups[0].id,kind});
const undoPair=s=>({action:'undo_change',slotId:'curl',sourceEventId:s.events.at(-1).id});
const removePair={action:'remove',slotId:'extension'};
const ordered=editPair(la,convertPair(la,'ordered_sequence'));
pairCase('live-convert-order',longA,ordered);
const orderedFirst=pairApply(ordered,'complete',0);
pairCase('live-convert-first',longA,orderedFirst);
pairRefuse('live-convert-wrong',longA,orderedFirst,'complete',4,'EXECUTION_GROUP_ORDER_REQUIRED');
const back=editPair(ordered,convertPair(ordered,'superset'));
pairCase('live-convert-back',longA,back);
pairCase('live-back-first',longA,pairApply(back,'complete',0));
pairCase('live-undo-convert',longA,editPair(ordered,undoPair(ordered)));
const removed=editPair(back,removePair);
pairCase('live-remove',longA,removed);
pairCase('live-unpaired-first',longA,pairApply(removed,'complete',4));
const restoredPair=editPair(removed,undoPair(removed));
pairCase('live-undo-remove',longA,restoredPair);
pairCase('live-restored-first',longA,pairApply(restoredPair,'complete',0));
pairCase('live-undo-add',longA,editPair(la,undoPair(la)));
const directOrder=editPair(unauthorized,{action:'add',slotId:'curl'});
pairCase('live-direct-order',unauthorized,directOrder);
function badEdit(name,original,s,sequenceChange,reason){
  const e={id:'bad-'+name,type:'edit_live_sequence',workoutId:s.workoutId,expectedRevision:s.revision,
    at:s.lastEventAt+1000,approved:true,sequenceChange};
  const result=reduceWorkout(s,e);
  assert.equal(result.status,'session_unresolved',name);
  assert.equal(result.reason,reason,name);
  pairCase(name,original,{...s,revision:s.revision+1,lastEventAt:e.at,events:[...s.events,e]},reason);
}
badEdit('live-protected-issued',alt,alt,removePair,'LIVE_SEQUENCE_UNSTARTED_AUTHORED_GROUP_REQUIRED');
badEdit('live-protected-started',longA,la1,removePair,'LIVE_SEQUENCE_UNSTARTED_AUTHORED_GROUP_REQUIRED');
badEdit('live-unchanged',longA,la,convertPair(la,'superset'),'STALE_OR_UNCHANGED_LIVE_SEQUENCE_CONVERSION');
badEdit('live-stale-group',longA,ordered,convertPair(la,'superset'),'STALE_OR_UNCHANGED_LIVE_SEQUENCE_CONVERSION');
badEdit('live-unauthorized-convert',unauthorized,directOrder,convertPair(directOrder,'superset'),'LIVE_SUPERSETS_NOT_AUTHORIZED');
badEdit('live-stale-undo',longA,ordered,undoPair(la),'LIVE_PAIR_UNDO_REQUIRES_LATEST_CHANGE');
badEdit('live-wrong-scope',longA,removed,{...undoPair(removed),slotId:'calf'},'LIVE_PAIR_UNDO_SCOPE_CHANGED');
badEdit('live-repeat-undo',longA,restoredPair,undoPair(restoredPair),'LIVE_PAIR_UNDO_REQUIRES_LATEST_CHANGE');
badEdit('live-late-undo',longA,la1,undoPair(la),'LIVE_PAIR_UNDO_REQUIRES_LATEST_CHANGE');
writeFileSync(pairOut,['iron-paired-set-replay-tsv-v4',...pairRows].join('\n')+'\n');
console.log('IRON_WEB_SHARED_PAIRED_SET_REPLAY '+pairRows.length+'/'+pairRows.length);

const amplifierOut=process.argv[7];assert.ok(amplifierOut);
const {compileTechnique}=await import('../../rewrite-engine/technique-policy.mjs');
const {EXERCISES}=await import('../../modules/next-engine/exercise-db.js');
const amplifierRows=[];
const adv=a=>['pain','interrupted','nonComparable','techniqueBreakdown'].some(k=>a?.[k]===true);
function ampStart(type,loads=[5,10,15,20,25,30,35,40,45,50],earlier={},last={},skip=false){
  const exerciseId='overhead_cable_triceps';
  const protocol=compileTechnique(EXERCISES.find(e=>e.id===exerciseId),'hypertrophy_isolation','hypertrophy_accumulation','advanced',type).proposal;
  assert.ok(protocol);
  const q=issueWorkout({workoutId:'amp-'+type,planRevision:'1',issuedAt:1000,exercises:[
    {identity:{slotId:'amp',exerciseId,gymId:'gym',equipmentInstanceId:'cable',attachmentId:'rope'},unit:'lb',role:'hypertrophy_isolation',
      targets:Array.from({length:3},()=>({kind:'working',load:50,reps:10,rir:2,unit:'lb',owner:'prescription',restSeconds:90})),
      technique:{protocol,inventory:{kind:'exact',unit:'lb',loads}}}]});
  assert.equal(q.status,'session_ready',JSON.stringify(q));
  let s=q.state;
  for(let i=0;i<3;i++){
    const actual={load:50,reps:10,rir:1,unit:'lb',...(i===0?earlier:i===2?last:{})};
    s=apply(s,{type:skip&&i===0?'skip':'complete',at:s.lastEventAt+1000,rowId:s.rows[i].id,...(skip&&i===0?{}:{actual})});
  }
  return {s,loads,type};
}
function ampCase(name,original,s=original.s,refusal=null,attempt=null){
  if(!refusal){const q=restoreWorkout(cold(s));assert.equal(q.status,'session_ready');assert.deepEqual(q.state,s);}
  const base=original.s.rows.filter(r=>r.kind==='working');
  const ext=s.rows.filter(r=>r.kind==='extension');
  const b=base.map(r=>[r.position,r.status,act(r.actual),adv(r.actual)].join('|')).join(';');
  const es=[...s.events.slice(3),...(attempt?[attempt]:[])].map(e=>{
    const row=s.rows.find(r=>r.id===e.rowId);
    return [row.stage,e.type,e.at,act(e.actual),adv(e.actual)].join('|');
  }).join(';');
  const wire=refusal?'':ext.map(r=>[r.stage,...r.issuedTarget.repRange,r.restBeforeSeconds,Math.round(r.issuedTarget.load*100),
    r.issuedTarget.rangeOfMotion,r.status,act(r.actual),r.completedAt??'~',r.stopReason??'~'].join('|')).join(';');
  amplifierRows.push([name,original.type,'lb',original.loads.map(n=>Math.round(n*100)).sort((a,b)=>a-b).join(','),b,base.at(-1).completedAt,es,
    refusal?'refused':'ready',refusal??base.at(-1).extensionResolution,wire].join('\t'));
}
function ampStep(s,stage,extra={},type='complete'){
  const row=s.rows.find(r=>r.kind==='extension'&&r.stage===stage);
  return apply(s,{type,at:s.lastEventAt+1000,rowId:row.id,...(type==='complete'?{actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:0,unit:'lb',...extra}}:{})});
}
const myo=ampStart('myo_reps');ampCase('myo-issued',myo);
const myo1=ampStep(myo.s,1);ampCase('myo-first',myo,myo1);
ampCase('myo-full',myo,ampStep(ampStep(myo1,2),3));
ampCase('myo-stop',myo,ampStep(myo1,2,{},'stop_extensions'));
ampCase('myo-short-stop',myo,ampStep(myo.s,1,{reps:2}));
ampCase('myo-pain-stop',myo,ampStep(myo.s,1,{pain:true}));
const drop=ampStart('drop_set');ampCase('drop-issued',drop);
const drop1=ampStep(drop.s,1);ampCase('drop-first',drop,drop1);
ampCase('drop-full',drop,ampStep(drop1,2));
ampCase('drop-coarse',ampStart('drop_set',[20,35,50]));
ampCase('drop-no-lower',ampStart('drop_set',[35,50]));
const partial=ampStart('lengthened_partials');ampCase('partial-issued',partial);
ampCase('partial-full',partial,ampStep(partial.s,1));
ampCase('earlier-adverse',ampStart('myo_reps',undefined,{pain:true}));
ampCase('earlier-skipped',ampStart('myo_reps',undefined,{},{},true));
ampCase('prefilled',ampStart('myo_reps',undefined,{},{rirSource:'prefilled'}));
ampCase('high-rir',ampStart('myo_reps',undefined,{},{rir:3}));
ampCase('unavailable-base',ampStart('myo_reps',[10,20,30,40]));
function ampRefuse(name,original,stage,load){
  const s=original.s,row=s.rows.find(r=>r.kind==='extension'&&r.stage===stage);
  const e={id:'invalid-'+name,type:'complete',workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,rowId:row.id,
    actual:{load,reps:row.issuedTarget.reps,rir:0,unit:'lb'}};
  const q=reduceWorkout(s,e);assert.equal(q.status,'session_unresolved');assert.equal(q.reason,'EXTENSION_SEQUENCE_OR_LOAD_MISMATCH');
  ampCase(name,original,s,q.reason,e);
}
ampRefuse('wrong-load',myo,1,45);
ampRefuse('wrong-order',myo,2,50);
writeFileSync(amplifierOut,['iron-amplifier-replay-tsv-v1',...amplifierRows].join('\n')+'\n');
console.log('IRON_WEB_SHARED_AMPLIFIER_REPLAY '+amplifierRows.length+'/'+amplifierRows.length);

const ampWorkoutOut=process.argv[8];assert.ok(ampWorkoutOut);
const awRows=[];
function awCase(name,original,s,refusal=null,attempt=null){
  if(!refusal){const q=restoreWorkout(cold(s));assert.equal(q.status,'session_ready');assert.deepEqual(q.state,s);}
  const work=s.rows.filter(r=>r.kind==='working'),ext=s.rows.filter(r=>r.kind==='extension');
  const issueWire=work.map(r=>[enc(r.id),r.position].join('|')).join(';');
  const eventWire=[...s.events,...(attempt?[attempt]:[])].map(e=>[enc(e.id),e.type,e.expectedRevision,e.at,opt(e.rowId),act(e.actual),adv(e.actual)].join('|')).join(';');
  const baseWire=work.map(r=>[r.status,act(r.actual),r.completedAt??'~'].join('|')).join(';');
  const extWire=ext.map(r=>[r.stage,...r.issuedTarget.repRange,r.restBeforeSeconds,Math.round(r.issuedTarget.load*100),r.issuedTarget.rangeOfMotion,r.status,act(r.actual),r.completedAt??'~',opt(r.stopReason)].join('|')).join(';');
  const timer=s.timer?[enc(s.timer.sourceRowId),s.timer.startedAt,s.timer.deadline].join('|'):'~';
  awRows.push([name,s.workoutId,original.type,original.loads.map(n=>Math.round(n*100)).sort((a,b)=>a-b).join(','),s.revision+(attempt?1:0),attempt?.at??s.lastEventAt,
    issueWire,eventWire,attempt?.type==='finish'?'finished':s.status,refusal??'ready',opt(work.at(-1).extensionResolution),baseWire,extWire,timer].join('\t'));
}
const awInitial=issueWorkout(myo.s.issuance).state;awCase('base-issued',myo,awInitial);
const awFirst=apply(awInitial,{type:'complete',at:2000,rowId:awInitial.rows[0].id,actual:{load:50,reps:10,rir:1,unit:'lb'}});awCase('base-first',myo,awFirst);
awCase('myo-trigger',myo,myo.s);awCase('myo-interstage',myo,myo1);
const awMyoFull=ampStep(ampStep(myo1,2),3);awCase('myo-final-rest',myo,awMyoFull);
awCase('myo-finished',myo,apply(awMyoFull,{type:'finish',at:awMyoFull.lastEventAt+1000}));
awCase('myo-athlete-stop',myo,ampStep(myo1,2,{},'stop_extensions'));
awCase('myo-technique-stop',myo,ampStep(myo.s,1,{reps:2}));
awCase('drop-trigger',drop,drop.s);awCase('drop-interstage',drop,drop1);awCase('drop-final-rest',drop,ampStep(drop1,2));
awCase('partial-trigger',partial,partial.s);awCase('partial-final-rest',partial,ampStep(partial.s,1));
const awBaseId=myo.s.rows.filter(r=>r.kind==='working').at(-1).id;
const awUndo=apply(myo.s,{type:'undo',at:myo.s.lastEventAt+1000,rowId:awBaseId});awCase('base-undo',myo,awUndo);
awCase('base-recomplete',myo,apply(awUndo,{type:'complete',at:awUndo.lastEventAt+1000,rowId:awBaseId,actual:{load:45,reps:10,rir:1,unit:'lb'}}));
const awHold=ampStart('myo_reps',undefined,{},{rir:3});awCase('hold-ordinary-rest',awHold,awHold.s);
function awRefuse(name,original,s,type,rowId,reason){
  const e={id:'bad-'+name,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...(rowId?{rowId}:{})};
  const q=reduceWorkout(s,e);assert.equal(q.status,'session_unresolved');assert.equal(q.reason,reason,name);
  awCase(name,original,s,reason,e);
}
awRefuse('finish-pending-refused',myo,myo.s,'finish',null,'PENDING_ROWS_REQUIRE_RESOLUTION');
awRefuse('resolved-base-undo-refused',myo,myo1,'undo',awBaseId,'RESOLVED_EXTENSION_PROTECTS_BASE');
awRefuse('earlier-base-undo-refused',myo,myo.s,'undo',myo.s.rows[0].id,'EXTENSION_EXPOSURE_PROTECTS_WORK');
awRefuse('extension-skip-refused',myo,myo.s,'skip',myo.s.rows.find(r=>r.kind==='extension').id,'USE_STOP_EXTENSIONS');
writeFileSync(ampWorkoutOut,['iron-amplifier-workout-tsv-v1',...awRows].join('\n')+'\n');
console.log('IRON_WEB_SHARED_AMPLIFIER_WORKOUT '+awRows.length+'/'+awRows.length);

const composedOut=process.argv[9];assert.ok(composedOut);
const composedRows=[];
function composedStart(sequence=false,two=false){
  const first=cold(myo.s.issuance.exercises[0]);
  const second=cold(drop.s.issuance.exercises[0]);
  second.identity={...second.identity,slotId:'other'};
  second.targets=second.targets.slice(0,2);
  if(!two)delete second.technique;
  const r=issueWorkout({workoutId:'composed-'+sequence+'-'+two,planRevision:'1',issuedAt:1000,exercises:[first,second],
    ...(sequence?{executionGroups:[{id:'seq',kind:'ordered_sequence',optionIds:['amp','other'],schedule:null}]}:{})});
  assert.equal(r.status,'session_ready',JSON.stringify(r));return r.state;
}
function composedCase(name,s,refusal=null,attempt=null){
  if(!refusal){const q=restoreWorkout(cold(s));assert.equal(q.status,'session_ready');assert.deepEqual(q.state,s);}
  const work=s.rows.filter(r=>r.kind==='working'),ext=s.rows.filter(r=>r.kind==='extension');
  const config=s.issuance.exercises.filter(e=>e.technique).map(e=>[enc(e.identity.slotId),e.technique.protocol.type,e.technique.inventory.loads.map(n=>Math.round(n*100)).sort((a,b)=>a-b).join(',')].join('|')).join(';');
  const eventWire=[...s.events,...(attempt?[attempt]:[])].map(e=>[enc(e.id),e.type,e.expectedRevision,e.at,opt(e.rowId),act(e.actual),adv(e.actual),recoveryWire(e)].join('|')).join(';');
  const issueWire=work.map(r=>[enc(r.id),enc(r.identity.slotId),r.position].join('|')).join(';');
  const resolutions=work.filter(r=>r.extensionResolution).map(r=>[enc(r.identity.slotId),r.extensionResolution].join('|')).join(';');
  const baseWire=work.map(r=>[r.status,act(r.actual),r.completedAt??'~'].join('|')).join(';');
  const extWire=ext.map(r=>[enc(r.identity.slotId),r.stage,...r.issuedTarget.repRange,r.restBeforeSeconds,Math.round(r.issuedTarget.load*100),r.issuedTarget.rangeOfMotion,r.status,act(r.actual),r.completedAt??'~',opt(r.stopReason)].join('|')).join(';');
  const timer=s.timer?[enc(s.timer.sourceRowId),s.timer.startedAt,s.timer.deadline,opt(s.timer.executionGroupId),opt(s.timer.nextRowId)].join('|'):'~';
  composedRows.push([name,s.workoutId,config,s.issuance.executionGroups?.length?'seq':'~',s.revision+(attempt?1:0),attempt?.at??s.lastEventAt,
    issueWire,eventWire,s.status,refusal??'ready',resolutions,baseWire,extWire,timer].join('\t'));
}
function composedBase(s,slot,position,type='complete'){
  const r=s.rows.find(r=>r.kind==='working'&&r.identity.slotId===slot&&r.position===position);
  return apply(s,{type,at:s.lastEventAt+1000,rowId:r.id,...(type==='complete'?{actual:{load:50,reps:10,rir:1,unit:'lb'}}:{})});
}
function composedExt(s,slot,stage,type='complete'){
  const r=s.rows.find(r=>r.kind==='extension'&&r.identity.slotId===slot&&r.stage===stage);
  return apply(s,{type,at:s.lastEventAt+1000,rowId:r.id,...(type==='complete'?{actual:{load:r.issuedTarget.load,reps:r.issuedTarget.reps,rir:0,unit:'lb'}}:{})});
}
function composedTrigger(s){for(let i=1;i<=3;i++)s=composedBase(s,'amp',i);return s;}
function composedBlock(name,s,reason){
  const row=s.rows.find(r=>r.identity.slotId==='other'&&r.position===1);
  const e={id:'bad-'+name,type:'complete',workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,rowId:row.id,actual:{load:50,reps:10,rir:1,unit:'lb'}};
  const q=reduceWorkout(s,e);assert.equal(q.status,'session_unresolved');assert.equal(q.reason,reason,name);
  composedCase(name,s,reason,e);
}
const cm=composedStart(false,true);composedCase('multi-issued',cm);
const cmt=composedTrigger(cm);composedCase('multi-trigger',cmt);
composedBlock('multi-blocked',cmt,'PENDING_EXTENSIONS_REQUIRE_RESOLUTION');
const cms=composedExt(cmt,'amp',1,'stop_extensions');composedCase('multi-stop',cms);
const cmo=composedBase(cms,'other',1);composedCase('multi-other',cmo);
const cm2=composedBase(cmo,'other',2);composedCase('multi-two-protocols',cm2);
const cmDone=composedExt(composedExt(cm2,'other',1),'other',2);
composedCase('multi-finished',apply(cmDone,{type:'finish',at:cmDone.lastEventAt+1000}));
const cs=composedStart(true);composedCase('seq-issued',cs);
const cst=composedTrigger(cs);composedCase('seq-trigger',cst);
composedBlock('seq-blocked',cst,'EXECUTION_GROUP_ORDER_REQUIRED');
const cs1=composedExt(cst,'amp',1);composedCase('seq-stage',cs1);
const css=composedExt(cs1,'amp',2,'stop_extensions');composedCase('seq-stop',css);
const csCross=composedBase(css,'other',1);composedCase('seq-cross',csCross);
const csDone=composedBase(csCross,'other',2);composedCase('seq-finished',apply(csDone,{type:'finish',at:csDone.lastEventAt+1000}));
const csUndo=composedBase(cst,'amp',3,'undo');composedCase('seq-undo',csUndo);
composedCase('seq-recomplete',composedBase(csUndo,'amp',3));
function composedRecover(s,choice='restart_remaining'){
  const previous={wallMs:s.lastEventAt,elapsedMs:s.lastEventAt,timebaseId:'amp-before'};
  const sample={wallMs:s.lastEventAt+600000,elapsedMs:1000,timebaseId:'amp-after'};
  const q=reviewWorkoutClockRecovery(s,captureWorkoutClock(s,previous).anchor,sample,choice);
  assert.equal(q.status,'workout_clock_recovery_review',JSON.stringify(q));
  return q;
}
function applyComposedRecovery(s,q=composedRecover(s)){
  return apply(s,{type:'recover_clock',at:q.at,recovery:q,approved:true});
}
function composedRecoveryRefuse(name,s,patch,reason){
  const q={...composedRecover(s),...patch};
  const e={id:'invalid-'+name,type:'recover_clock',workoutId:s.workoutId,expectedRevision:s.revision,at:q.at,recovery:q,approved:true};
  const r=reduceWorkout(s,e);assert.equal(r.status,'session_unresolved');assert.equal(r.reason,reason,name);
  composedCase(name,s,reason,e);
}
const cmRecover=applyComposedRecovery(cmt);composedCase('multi-recovery-trigger',cmRecover);
const cmRecoverStop=composedExt(cmRecover,'amp',1,'stop_extensions');
assert.equal(cmRecoverStop.timer.startedAt,cmRecover.lastEventAt);
assert.equal(cmRecoverStop.timer.deadline,cmRecover.lastEventAt+90000);
composedCase('multi-recovery-stop',cmRecoverStop);
const cmStage=composedExt(cmt,'amp',1);
const cmStageRecover=applyComposedRecovery(cmStage);composedCase('multi-recovery-stage',cmStageRecover);
composedCase('multi-recovery-complete',composedExt(cmStageRecover,'amp',2));
composedRecoveryRefuse('multi-recovery-dismiss-refused',cmt,{choice:'dismiss_countdown'},'PENDING_EXTENSION_REST_REQUIRES_RESTART');
composedRecoveryRefuse('multi-recovery-forged',cmt,{remainingMs:1},'INVALID_CLOCK_RECOVERY_EVENT');
const csRecover=applyComposedRecovery(cst);composedCase('seq-recovery-trigger',csRecover);
const csRecoverStop=composedExt(csRecover,'amp',1,'stop_extensions');
assert.equal(csRecoverStop.timer.startedAt,csRecover.lastEventAt);
composedCase('seq-recovery-stop',csRecoverStop);
composedCase('seq-recovery-cross',composedBase(csRecoverStop,'other',1));
composedCase('seq-recovery-undo',composedBase(csRecover,'amp',3,'undo'));
composedRecoveryRefuse('seq-recovery-dismiss-refused',css,{choice:'dismiss_countdown'},'PENDING_GROUP_REST_REQUIRES_RESTART');
composedCase('multi-resolved-dismiss',applyComposedRecovery(cms,composedRecover(cms,'dismiss_countdown')));
writeFileSync(composedOut,['iron-composed-amplifier-tsv-v2',...composedRows].join('\n')+'\n');
console.log('IRON_WEB_SHARED_COMPOSED_AMPLIFIER '+composedRows.length+'/'+composedRows.length);

const manualOut=process.argv[10];assert.ok(manualOut);
const manualRows=[];
function manualStart(earlier={},last={},skip=false,count=3){
  const ex=cold(myo.s.issuance.exercises[0]);delete ex.technique;
  const r=issueWorkout({workoutId:'manual-portable',planRevision:'1',issuedAt:1000,exercises:[ex]});
  assert.equal(r.status,'session_ready');let s=r.state;
  for(let i=0;i<count;i++)s=apply(s,{type:skip&&i===0?'skip':'complete',at:s.lastEventAt+1000,rowId:s.rows[i].id,
    ...(skip&&i===0?{}:{actual:{load:50,reps:10,rir:1,unit:'lb',...(i===0?earlier:i===2?last:{})}})});
  return s;
}
function manualReview(s,type='myo_reps',loads=[5,10,15,20,25,30,35,40,45,50]){
  const protocol=cold(({myo_reps:myo,drop_set:drop,lengthened_partials:partial})[type].s.issuance.exercises[0].technique.protocol);
  return {status:'manual_amplifier_review',policyVersion:'manual-amplifier-v1',workoutId:s.workoutId,workoutRevision:s.revision,
    slotId:'amp',baseRowId:s.rows.filter(r=>r.kind==='working').at(-1).id,protocol,inventory:{kind:'exact',unit:'lb',loads},
    audit:{beforeSeconds:300,afterSeconds:300+protocol.extraSeconds,maximumSeconds:900,workingSets:3,extraFatigueSetUnits:protocol.extraFatigueSetUnits}};
}
function manualCase(name,s,q=manualReview(s),reason=null,extra={}){
  const e={id:'manual-'+name,type:'start_manual_amplifier',workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,review:q,approved:true,...extra};
  const r=reduceWorkout(s,e);if(reason){assert.equal(r.status,'session_unresolved',name);assert.equal(r.reason,reason,name);}
  else {assert.equal(r.status,'session_ready',JSON.stringify(r));const c=restoreWorkout(cold(r.state));assert.equal(c.status,'session_ready');assert.deepEqual(c.state,r.state);assert.deepEqual(r.state.issuance,s.issuance);}
  const p=q.protocol,a=q.audit;
  const reviewWire=[q.status,q.policyVersion,enc(q.workoutId),q.workoutRevision,enc(q.slotId),enc(q.baseRowId),
    [p.type,p.policyVersion,p.appliesTo,p.extraSeconds,p.additionalWorkingSets,p.extraDoseCredit,p.extraFatigueSetUnits,p.stopOnTechniqueBreakdown].join(','),
    p.stages.map(t=>[t.stage,...t.reps,t.restBeforeSeconds,t.activeSeconds,t.loadPermille,t.rangeOfMotion].join(',')).join(';'),
    q.inventory.unit,q.inventory.loads.map(n=>Math.round(n*100)).sort((a,b)=>a-b).join(','),
    [a.beforeSeconds,a.afterSeconds,a.maximumSeconds,a.workingSets,a.extraFatigueSetUnits].join(',')].join('|');
  const events=s.events.map(e=>[enc(e.id),e.type,e.expectedRevision,e.at,opt(e.rowId),act(e.actual),adv(e.actual),recoveryWire(e)].join('|')).join(';');
  const ext=reason?'':r.state.rows.filter(r=>r.kind==='extension').map(r=>[r.stage,...r.issuedTarget.repRange,r.restBeforeSeconds,Math.round(r.issuedTarget.load*100),r.issuedTarget.rangeOfMotion].join('|')).join(';');
  const timer=reason?'~':[enc(r.state.timer.sourceRowId),r.state.timer.startedAt,r.state.timer.deadline].join('|');
  manualRows.push([name,s.workoutId,s.revision,s.lastEventAt,s.rows.filter(r=>r.kind==='working').map(r=>[enc(r.id),r.position].join('|')).join(';'),
    events,[enc(e.id),e.expectedRevision,e.at,e.approved].join('|'),reviewWire,reason??'ready',ext,timer,reason?false:r.state.rows.filter(r=>r.kind==='extension').every(r=>r.manualAmplifier===true),'~','~','~','','~'].join('\t'));
}
const man=manualStart();
manualCase('manual-myo',man);
manualCase('manual-drop',man,manualReview(man,'drop_set'));
manualCase('manual-partials',man,manualReview(man,'lengthened_partials'));
manualCase('manual-window-edge',man,manualReview(man),null,{at:man.lastEventAt+30000});
manualCase('manual-expired',man,manualReview(man),'MANUAL_AMPLIFIER_REST_WINDOW_EXPIRED',{at:man.lastEventAt+30001});
manualCase('manual-unapproved',man,manualReview(man),'EXPLICIT_MANUAL_AMPLIFIER_APPROVAL_REQUIRED',{approved:false});
manualCase('manual-stale-review',man,{...manualReview(man),workoutRevision:0},'MANUAL_AMPLIFIER_REQUIRES_CURRENT_CLEAN_FINAL_SET');
const mq=manualReview(man);manualCase('manual-audit-forged',man,{...mq,audit:{...mq.audit,afterSeconds:1}},'MANUAL_AMPLIFIER_AUDIT_REQUIRED');
const badProto=cold(mq);badProto.protocol.stages[0].loadPermille=500;manualCase('manual-protocol-forged',man,badProto,'MANUAL_AMPLIFIER_AUDIT_REQUIRED');
const high=manualStart({},{rir:3});manualCase('manual-high-rir',high,manualReview(high),'VERIFIED_FINAL_WORKING_SET_REQUIRED');
const pref=manualStart({},{rirSource:'prefilled'});manualCase('manual-prefilled',pref,manualReview(pref),'FINAL_WORKING_EFFORT_NOT_REPORTED');
const pain=manualStart({pain:true});manualCase('manual-earlier-pain',pain,manualReview(pain),'BASE_EXPOSURE_NOT_ELIGIBLE');
const skip=manualStart({},{},true);manualCase('manual-earlier-skip',skip,manualReview(skip),'BASE_EXPOSURE_NOT_ELIGIBLE');
manualCase('manual-no-stock',man,manualReview(man,'drop_set',[35,50]),'EXTENSION_LOAD_UNAVAILABLE');
const manRec=applyComposedRecovery(man);manualCase('manual-recovered-old',manRec,manualReview(manRec),'MANUAL_AMPLIFIER_REQUIRES_CURRENT_CLEAN_FINAL_SET');
const pre=applyComposedRecovery(manualStart({},{},false,2));
const fresh=apply(pre,{type:'complete',at:pre.lastEventAt+1000,rowId:pre.rows[2].id,actual:{load:50,reps:10,rir:1,unit:'lb'}});
manualCase('manual-fresh-after-recovery',fresh);
manualCase('manual-wrong-base',man,{...mq,baseRowId:man.rows[0].id},'MANUAL_AMPLIFIER_REQUIRES_CURRENT_CLEAN_FINAL_SET');
manualCase('manual-stale-command',man,mq,'STALE_SESSION_REVISION',{expectedRevision:0});
function manualExecStart(s=man,type='myo_reps'){
  const review=manualReview(s,type);
  return apply(s,{type:'start_manual_amplifier',at:s.lastEventAt+1000,review,approved:true});
}
function manualExecCase(name,s,reason=null,attempt=null){
  const index=s.events.findIndex(e=>e.type==='start_manual_amplifier'),e=s.events[index],q=e.review;
  const prefix=s.events.slice(0,index),p=q.protocol,a=q.audit;
  const wireEvents=events=>events.map(e=>[enc(e.id),e.type,e.expectedRevision,e.at,opt(e.rowId),act(e.actual),adv(e.actual),recoveryWire(e)].join('|')).join(';');
  const reviewWire=[q.status,q.policyVersion,enc(q.workoutId),q.workoutRevision,enc(q.slotId),enc(q.baseRowId),
    [p.type,p.policyVersion,p.appliesTo,p.extraSeconds,p.additionalWorkingSets,p.extraDoseCredit,p.extraFatigueSetUnits,p.stopOnTechniqueBreakdown].join(','),
    p.stages.map(t=>[t.stage,...t.reps,t.restBeforeSeconds,t.activeSeconds,t.loadPermille,t.rangeOfMotion].join(',')).join(';'),
    q.inventory.unit,q.inventory.loads.map(n=>Math.round(n*100)).sort((a,b)=>a-b).join(','),
    [a.beforeSeconds,a.afterSeconds,a.maximumSeconds,a.workingSets,a.extraFatigueSetUnits].join(',')].join('|');
  if(!reason){const c=restoreWorkout(cold(s));assert.equal(c.status,'session_ready');assert.deepEqual(c.state,s);}
  const ext=s.rows.filter(r=>r.kind==='extension');
  const stages=ext.map(r=>[r.stage,...r.issuedTarget.repRange,r.restBeforeSeconds,Math.round(r.issuedTarget.load*100),r.issuedTarget.rangeOfMotion,r.status,act(r.actual),r.completedAt??'~',opt(r.stopReason)].join('|')).join(';');
  const timer=s.timer?[enc(s.timer.sourceRowId),s.timer.startedAt,s.timer.deadline].join('|'):'~';
  let receipt='~',extensions='';
  if(!reason&&s.status==='finished'){
    const rr=workoutReceipts(s);assert.equal(rr.status,'receipts_ready');assert.equal(rr.receipts.length,1);
    const r=rr.receipts[0];receipt=[enc(r.identity.slotId),r.unit,r.sessionRevision,r.completedAt,r.sets.map(x=>[x.position,x.status,x.load==null?'~':Math.round(x.load*100),x.reps??'~',x.rir??'~'].join(',')).join(':')].join('|');
    extensions=rr.extensionReceipts.map((r,i)=>{
      assert.equal(r.stage,ext[i].stage);assert.deepEqual(r.actual,ext[i].actual);assert.deepEqual(r.target,ext[i].issuedTarget);
      assert.equal(r.status,ext[i].status);assert.equal(r.completedAt,ext[i].completedAt);assert.equal(r.stopReason,ext[i].stopReason);
      return [enc(r.workoutId),enc(r.slotId),enc(r.baseRowId),enc(r.baseReceiptId),r.techniqueType,r.manualAmplifier===true].join('|');
    }).join(';');
  }
  manualRows.push([name,s.workoutId,prefix.length,prefix.at(-1)?.at??s.issuedAt,s.rows.filter(r=>r.kind==='working').map(r=>[enc(r.id),r.position].join('|')).join(';'),
    wireEvents(prefix),[enc(e.id),e.expectedRevision,e.at,e.approved].join('|'),reviewWire,reason??'ready',stages,timer,true,
    wireEvents([...s.events.slice(index+1),...(attempt?[attempt]:[])]),attempt?.type==='finish'?'finished':s.status,receipt,extensions,ext.every(r=>r.manualAmplifier===true)].join('\t'));
}
function manualExecRefuse(name,s,event,reason){
  const e={id:'bad-'+name,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...event};
  const r=reduceWorkout(s,e);assert.equal(r.status,'session_unresolved');assert.equal(r.reason,reason,name);
  manualExecCase(name,s,reason,e);
}
const mx=manualExecStart();manualExecCase('exec-trigger',mx);
const mx1=ampStep(mx,1);manualExecCase('exec-stage',mx1);
const mxAll=ampStep(ampStep(mx1,2),3);manualExecCase('exec-full',mxAll);
manualExecCase('exec-finish',apply(mxAll,{type:'finish',at:mxAll.lastEventAt+1000}));
manualExecCase('exec-stop',ampStep(mx1,2,{},'stop_extensions'));
manualExecCase('exec-pain-stop',ampStep(mx,1,{pain:true}));
const mxDrop=manualExecStart(man,'drop_set');manualExecCase('exec-drop',ampStep(ampStep(mxDrop,1),2));
manualExecCase('exec-partial',ampStep(manualExecStart(man,'lengthened_partials'),1));
const mxRec=applyComposedRecovery(mx1);manualExecCase('exec-recover',mxRec);
const mxStop=ampStep(mxRec,2,{},'stop_extensions');manualExecCase('exec-recover-stop',mxStop);
manualExecCase('exec-recover-finish',apply(mxStop,{type:'finish',at:mxStop.lastEventAt+1000}));
manualExecRefuse('exec-pending-finish',mx,{type:'finish'},'PENDING_ROWS_REQUIRE_RESOLUTION');
manualExecRefuse('exec-protect-base',mx,{type:'undo',rowId:man.rows.at(-1).id},'RESOLVED_EXTENSION_PROTECTS_BASE');
manualExecRefuse('exec-skip',mx,{type:'skip',rowId:mx.rows.find(r=>r.kind==='extension').id},'USE_STOP_EXTENSIONS');
const mxq=composedRecover(mx);
manualExecRefuse('exec-dismiss-refused',mx,{type:'recover_clock',at:mxq.at,recovery:{...mxq,choice:'dismiss_countdown'},approved:true},'PENDING_EXTENSION_REST_REQUIRES_RESTART');
manualExecRefuse('exec-forged-recovery',mx,{type:'recover_clock',at:mxq.at,recovery:{...mxq,remainingMs:1},approved:true},'INVALID_CLOCK_RECOVERY_EVENT');
writeFileSync(manualOut,['iron-manual-amplifier-tsv-v2',...manualRows].join('\n')+'\n');
console.log('IRON_WEB_SHARED_MANUAL_AMPLIFIER '+manualRows.length+'/'+manualRows.length);

import {exportScheduled,exportProgression} from './export-scheduled.mjs';
exportScheduled(out+'.scheduled');
exportProgression(out+'.progression');

const manualReceipts=['iron-scheduled-manual-v1'];
for(const type of ['myo_reps','drop_set','lengthened_partials']){
  for(const mode of ['complete','stop','pain','reported']){
    const ex=cold(man.issuance.exercises[0]);
    ex.identity={exerciseId:'overhead_cable_triceps',slotId:'amp',gymId:'gym',equipmentInstanceId:'cable',attachmentId:'rope'};
    const issued=issueWorkout({workoutId:'manual',planRevision:'r',planId:'p',weekId:'w',dayId:'d',issuedAt:1000,exercises:[ex]});
    assert.equal(issued.status,'session_ready');
    let s=issued.state;
    for(const r of s.rows)s=apply(s,{type:'complete',at:s.lastEventAt+1000,rowId:r.id,actual:{load:50,reps:10,rir:1,unit:'lb'}});
    s=manualExecStart(s,type);
    for(const stage of s.rows.filter(r=>r.kind==='extension')){
      if(s.rows.find(r=>r.id===stage.id).status!=='pending')break;
      s=ampStep(s,stage.stage,mode==='pain'?{pain:true}:mode==='reported'?{rirSource:'reported'}:{},
        mode==='stop'?'stop_extensions':'complete');
    }
    s=apply(s,{type:'finish',at:s.lastEventAt+1000});
    const receipts=workoutReceipts(s);
    assert.equal(receipts.status,'receipts_ready');
    assert.equal(receipts.receipts[0].plannedWorkingSets,3);
    assert.equal(receipts.extensionReceipts.length,s.rows.length-3);
    manualReceipts.push([type,mode,JSON.stringify(receipts)].join('\t'));
  }
}
writeFileSync(out+'.manual-receipts',manualReceipts.join('\n')+'\n');
console.log('IRON_WEB_SCHEDULED_MANUAL_RECEIPTS',manualReceipts.length-1);

import {exportWorkload} from './workload.mjs';
exportWorkload(out+'.workload');

import {exportOrdinaryLongitudinal} from './ordinary-longitudinal.mjs';
exportOrdinaryLongitudinal(out+'.ordinary-longitudinal');
