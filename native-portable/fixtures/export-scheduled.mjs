import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {compileTopBackoff,reviewTopBackoff} from '../../rewrite-engine/strength-scheme.mjs';
import {compileStrengthCurve} from '../../rewrite-engine/strength-intensity-curve.mjs';
import {issueWorkout,reduceWorkout,restoreWorkout,workoutReceipts} from '../../rewrite-engine/session-runtime.mjs';
import {captureWorkoutClock,reviewRestAlert} from '../../rewrite-engine/workout-clock.mjs';

export function exportScheduled(path){
  const lines=['iron-scheduled-v1'];
  for(const phase of ['strength_accumulation','intensification','peak']){
    for(const weeks of [2,3,4,7,12,104])for(let week=1;week<=weeks;week++){
      for(const exposure of ['heavy','moderate','light']){
        const minimumReps=exposure==='heavy'?1:exposure==='moderate'?3:5;
        const c=compileStrengthCurve({phase,week,weeks,blockId:'block',exposure,minimumReps});
        lines.push(['curve',phase,week,weeks,exposure,minimumReps,c.stage,c.topReps,c.backoffReps,c.topRir,c.backoffRir].join('\t'));
      }
    }
    for(let week=1;week<=4;week++)for(const mode of ['clean','skipped','adverse','corrected','undo']){
      const unit=week%2?'lb':'kg';
      const identity={exerciseId:'barbell_bench',slotId:'upper:"bench"',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
      const curl={exerciseId:'db_curl',slotId:'curl-β',gymId:'g',equipmentInstanceId:'db',attachmentId:'none'};
      const strengthScheme=compileTopBackoff({phase,week,weeks:4,blockId:'block',role:'primary_strength',sets:3,rir:2,experience:'advanced'});
      const inventory={kind:'exact',unit,loads:[100,82.5,92.5,87.5,60]};
      const review=reviewTopBackoff({scheme:strengthScheme,inventory,identity,asOf:1000,
        basis:{identity,unit,load:100,approved:true,referenceReceiptId:null}});
      assert.equal(review.status,'progression_review');
      const target={kind:'working',owner:'prescription',unit,restSeconds:90};
      const input={workoutId:'session',issuedAt:1000,planId:'plan',planRevision:'v2',weekId:'w'+week,dayId:'d1',
        exercises:[{identity,role:'primary_strength',unit,strengthScheme,targets:review.targets.map(t=>({...target,...t}))},
          {identity:curl,role:'hypertrophy_isolation',unit,targets:[{...target,load:12.25,reps:12,rir:2}]}]};
      let result=issueWorkout(input);
      assert.equal(result.status,'session_ready',result.reason);
      let s=result.state;
      const targets=s.rows.map(r=>[r.id,r.issuedTarget.load,r.issuedTarget.reps,r.issuedTarget.rir,r.issuedTarget.restSeconds]);
      function commit(event){
        result=reduceWorkout(s,{id:'e'+s.revision,at:s.lastEventAt+1000,workoutId:s.workoutId,expectedRevision:s.revision,...event});
        assert.equal(result.status,'session_ready',result.reason);
        const restored=restoreWorkout(JSON.parse(JSON.stringify(result.state)));
        assert.deepEqual(restored.state,result.state);
        s=restored.state;
      }
      let generation;
      for(const [i,row] of s.rows.entries()){
        const {load,reps,rir}=row.issuedTarget;
        if(mode==='skipped'&&i===1)commit({type:'skip',rowId:row.id});
        else commit({type:'complete',rowId:row.id,actual:{load,reps,rir:i===3?null:rir,unit,
          ...(mode==='adverse'&&i===0?{pain:true,interrupted:true,nonComparable:true,techniqueBreakdown:true}:{})}});
        if(i===0){
          const sample={timebaseId:'boot-7',elapsedMs:3000,wallMs:5000};
          generation=reviewRestAlert(s,captureWorkoutClock(s,sample).anchor,sample).alert.id;
        }
      }
      commit({type:'finish'});
      if(mode==='corrected'||mode==='undo'){
        const before=s.rows[0].actual,actual={...before,reps:before.reps+1};
        commit({type:'correct_finished_actual',rowId:s.rows[0].id,before,actual});
        if(mode==='undo')commit({type:'correct_finished_actual',rowId:s.rows[0].id,before:actual,actual:before,undoCorrectionId:s.events.at(-1).id});
      }
      const receipt=workoutReceipts(s);
      assert.equal(receipt.status,'receipts_ready');
      lines.push(['workout',phase,week,mode,JSON.stringify(targets),generation,JSON.stringify(receipt)].join('\t'));
    }
  }
  writeFileSync(path,lines.join('\n')+'\n');
  console.log('IRON_WEB_SCHEDULED',lines.length-1);
}
