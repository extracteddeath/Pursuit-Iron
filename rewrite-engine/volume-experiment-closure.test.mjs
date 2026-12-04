import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewVolumeExperiment,reviewVolumeExperimentOutcome} from './observed-volume.mjs';

function fixture({changed=true, invalid=false}={}){
    const baseline=Array.from({length:4},(_,i)=>({id:'b'+i,phase:'hypertrophy_accumulation',status:'completed'}));
    const experiment={id:'experiment',phase:'hypertrophy_accumulation',status:'completed',
        volumeExperiment:{policyVersion:'volume-experiment-v1',baselineWeekIds:baseline.map(w=>w.id),
            baselineWeekId:'b3',target:'direct.biceps',baselineMilliSets:8000,
            proposedMilliSets:invalid?10000:9000,beforeSets:3,afterSets:4,slotId:'curl',dayId:'upper',exerciseId:'curl'}};
    const end={id:'end',phase:changed?'mixed_accumulation':'hypertrophy_accumulation',status:'completed'};
    const workspace={revision:1,plans:[{id:'plan',revision:1,continuous:{permissions:{volume:true}},
        weeks:[...baseline,experiment,end]}]};
    return {workspace,planId:'plan',catalog:[],asOf:1000,target:'direct.biceps',
        feedback:{target:'direct.biceps',weekId:'end',recovery:'adequate',discomfort:'none',
            availableTime:true,wantsDoseExperiment:true,reviewedExperimentWeekId:'experiment'}};
}

test('phase change requires explicit inconclusive closure and still requires new evidence',()=>{
    const input=fixture();
    assert.equal(reviewVolumeExperimentOutcome(input).outcome,'phase_changed');
    assert.equal(reviewVolumeExperiment(input).reason,'PRIOR_VOLUME_EXPERIMENT_REVIEW_REQUIRED');
    input.feedback.priorExperimentDisposition='close_without_conclusion';
    const result=reviewVolumeExperiment(input);
    assert.equal(result.reason,'FOUR_COMPARABLE_TRAINING_WEEKS_REQUIRED');
    assert.equal(result.mayAutoApply,false);
    input.feedback.reviewedExperimentWeekId='other';
    assert.equal(reviewVolumeExperiment(input).reason,'PRIOR_VOLUME_EXPERIMENT_REVIEW_REQUIRED');
});

test('pending or invalid experiment cannot be closed as inconclusive',()=>{
    for(const input of [fixture({changed:false}),fixture({invalid:true})]){
        input.feedback.priorExperimentDisposition='close_without_conclusion';
        assert.equal(reviewVolumeExperiment(input).reason,'PRIOR_VOLUME_EXPERIMENT_REVIEW_REQUIRED');
    }
});
