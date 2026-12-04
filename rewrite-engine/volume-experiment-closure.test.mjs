import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewVolumeExperiment,reviewVolumeExperimentOutcome,experimentRosterUnchanged,stableExperimentBaseline,reviewVolumeExperimentDecision} from './observed-volume.mjs';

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

test('isolated trial refuses unrelated work changes despite unchanged target dose',()=>{
    const metadata={slotId:'curl',dayId:'upper',exerciseId:'curl',beforeSets:3};
    const receipt=(id,n)=>({dayId:'upper',identity:{slotId:id,exerciseId:id,gymId:'g',
        equipmentInstanceId:id,attachmentId:'none'},unit:'lb',plannedWorkingSets:n,
        sets:Array.from({length:n},(_,i)=>({position:i+1,status:'performed'}))});
    const baseline=()=>Array.from({length:8},(_,j)=>[receipt('curl',j<4?3:4),receipt('press',4),receipt('row',3)]);
    assert.equal(experimentRosterUnchanged(baseline(),metadata),true);
    const increased=baseline();increased[6][1]=receipt('press',5);
    assert.equal(experimentRosterUnchanged(increased,metadata),false);
    const redistributed=baseline();redistributed[5][1]=receipt('press',5);redistributed[5][2]=receipt('row',2);
    assert.equal(experimentRosterUnchanged(redistributed,metadata),false);
    const baselineDrift=baseline();baselineDrift[0][2]=receipt('row',4);
    assert.equal(experimentRosterUnchanged(baselineDrift,metadata),false);
    const extra=baseline();extra[7][0]=receipt('curl',5);
    assert.equal(experimentRosterUnchanged(extra,metadata),false);
    const skipped=baseline();skipped[5][2].sets[0].status='skipped';
    assert.equal(experimentRosterUnchanged(skipped,metadata),false);
    const duplicate=baseline();duplicate[2][2]=receipt('press',4);
    assert.equal(experimentRosterUnchanged(duplicate,metadata),false);
    const changed=baseline();changed[7][1].identity.equipmentInstanceId='other';
    assert.equal(experimentRosterUnchanged(changed,metadata),false);
});

test('before approval, all four baseline weeks must have identical working dose and identities',()=>{
    const receipt=(id,n)=>({dayId:'upper',identity:{slotId:id,exerciseId:id,gymId:'g',
        equipmentInstanceId:id,attachmentId:'none'},unit:'lb',plannedWorkingSets:n,
        sets:Array.from({length:n},(_,i)=>({position:i+1,status:'performed'}))});
    const baseline=()=>Array.from({length:4},()=>[receipt('curl',3),receipt('press',4),receipt('row',3)]);
    assert.equal(stableExperimentBaseline(baseline()),true);
    const redistributed=baseline();redistributed[0][1]=receipt('press',5);redistributed[0][2]=receipt('row',2);
    assert.equal(stableExperimentBaseline(redistributed),false);
    const differentMachine=baseline();differentMachine[1][2].identity.equipmentInstanceId='other';
    assert.equal(stableExperimentBaseline(differentMachine),false);
    const skipped=baseline();skipped[2][1].sets[0].status='skipped';
    assert.equal(stableExperimentBaseline(skipped),false);
    assert.equal(stableExperimentBaseline(baseline().slice(1)),false);
    const duplicate=baseline();duplicate[0][2]=receipt('press',4);
    assert.equal(stableExperimentBaseline(duplicate),false);
});

test('independent inconclusive closure records evidence and cannot close pending or invalid trials',()=>{
    const input=fixture(),decision={experimentWeekId:'experiment',disposition:'close_without_conclusion',confirmed:true};
    const result=reviewVolumeExperimentDecision({...input,decision});
    assert.equal(result.status,'volume_decision_review');
    assert.equal(result.record.outcome.outcome,'phase_changed');
    assert.equal(result.mayAutoApply,false);
    const plan=input.workspace.plans[0];plan.volumeExperimentDecisions=[result.record];
    assert.equal(reviewVolumeExperimentDecision({...input,decision}).reason,'EXPERIMENT_ALREADY_RESOLVED');
    assert.equal(reviewVolumeExperiment(input).reason,'FOUR_COMPARABLE_TRAINING_WEEKS_REQUIRED');
    for(const x of [fixture({changed:false}),fixture({invalid:true})])
        assert.equal(reviewVolumeExperimentDecision({...x,decision}).status,'volume_decision_unresolved');
    assert.equal(reviewVolumeExperimentDecision({...fixture(),decision:{...decision,confirmed:false}}).reason,
        'EXPLICIT_CURRENT_EXPERIMENT_DECISION_REQUIRED');
});
