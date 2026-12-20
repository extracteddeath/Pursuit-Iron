import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {reviewDoubleProgression} from '../../rewrite-engine/double-progression.mjs';
import {issueWorkout,reduceWorkout,restoreWorkout,workoutReceipts} from '../../rewrite-engine/session-runtime.mjs';

const modes=['earn','unknown','skip','hold','miss','reserve','earn','corrected'];
export function exportOrdinaryLongitudinal(path){
  const lines=['iron-stable-ordinary-longitudinal-v1'];
  let sessions=0,sets=0;const outcomes=new Set();
  for(const [name,weeks,unit,count,initial] of [['short',12,'kg',2,50],['medium',26,'lb',3,100],['long',52,'lb',4,100]]){
    const identity={exerciseId:'cable_triceps',slotId:'accessory',gymId:'g',equipmentInstanceId:'cable',attachmentId:'rope'};
    const inventory={kind:'exact',unit,loads:Array.from({length:101},(_,i)=>25+i*2.5)};
    const prescription={sets:count,reps:[8,12],rir:2,method:'double'};
    const history=[];
    lines.push(['PROFILE',name,weeks,unit,count,initial*100].join('\t'));
    for(let week=1;week<=weeks;week++){
      const issuedAt=week*604800000+1000;
      const before=structuredClone(history);
      const review=reviewDoubleProgression({identity,inventory,prescription,history,asOf:issuedAt,
        loadingMode:'external_load',...(week===1?{calibrationLoad:initial}:{})});
      assert.equal(review.status,'progression_review',review.reason);
      assert.equal(review.mayAutoApply,false);
      assert.deepEqual(history,before);
      assert.equal(review.referenceId,week===1?null:history.at(-1).receiptId);
      assert(review.targets.every(t=>inventory.loads.includes(t.load)&&t.reps>=8&&t.reps<=12&&t.rir===2));
      const workoutId=name+'-'+week,weekId='w'+week;
      const issue=issueWorkout({workoutId,weekId,issuedAt,planRevision:'r',planId:name,dayId:'d',
        exercises:[{identity,role:'hypertrophy_isolation',unit,targets:review.targets.map(t=>
          ({...t,kind:'working',owner:'prescription',restSeconds:90}))}]});
      assert.equal(issue.status,'session_ready',issue.reason);
      let state=issue.state;
      function commit(event){
        const q=reduceWorkout(state,{workoutId,expectedRevision:state.revision,id:'e'+state.revision,
          at:state.lastEventAt+1000,...event});
        assert.equal(q.status,'session_ready',q.reason);
        state=restoreWorkout(JSON.parse(JSON.stringify(q.state))).state;
        assert.deepEqual(state,q.state);
      }
      const mode=modes[(week-1)%modes.length];
      for(const [i,row] of state.rows.entries()){
        if(mode==='skip'&&i===count-1){commit({type:'skip',rowId:row.id});continue;}
        const reps=mode==='earn'||mode==='unknown'||mode==='corrected'?12:mode==='miss'?6:mode==='reserve'?11:9;
        const rir=mode==='unknown'&&i===0?null:mode==='miss'?0:mode==='reserve'?3:2;
        commit({type:'complete',rowId:row.id,actual:{load:row.issuedTarget.load,reps,rir,unit}});
        sets++;
      }
      commit({type:'finish'});
      if(mode==='corrected'){
        const before=state.rows[0].actual;
        commit({type:'correct_finished_actual',rowId:state.rows[0].id,before,actual:{...before,reps:10}});
      }
      const receipt=workoutReceipts(state);
      assert.equal(receipt.status,'receipts_ready');
      assert.equal(receipt.receipts.length,1);
      history.push(receipt.receipts[0]);
      const targets=review.targets.map(t=>[Math.round(t.load*100),t.reps,t.rir].join(':')).join(',');
      lines.push(['WEEK',week,mode,review.reason,review.referenceId??'-',targets,JSON.stringify(receipt)].join('\t'));
      outcomes.add(review.reason);sessions++;
    }
    assert.equal(history.length,weeks);
  }
  for(const reason of ['EXPLICIT_CALIBRATION','ALL_SETS_EARNED_NEXT_INCREMENT','HOLD_VERIFIED_LOAD',
      'HOLD_INCOMPLETE_EXPOSURE','REPEATED_VERIFIED_HARD_MISS'])assert(outcomes.has(reason),reason);
  assert.equal(sessions,90);
  writeFileSync(path,lines.join('\n')+'\n');
  console.log('IRON_WEB_LONGITUDINAL '+JSON.stringify({sessions,performedSets:sets,profiles:3,outcomes:[...outcomes].sort()}));
}
