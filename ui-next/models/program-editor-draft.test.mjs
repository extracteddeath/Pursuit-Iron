import test from 'node:test';
import assert from 'node:assert/strict';
import {draftCovers,draftEntry,draftTarget,putProgramDraft,changeDraftScope,exactProgramEditDiff,programDraftSourceMatches,programDraftPreview,remainingProgramDrafts,programDayTimePreview,programReviewSourceMatches,exactProgramResetDiff,programScenarioSteps,exactProgramScenario} from './program-editor-draft.mjs';

const row=(sets,rir,exerciseId='curl')=>({slotId:'slot',exerciseId,sets,prescription:{reps:[8,12],rir,restSeconds:90,progressionMethod:'double'}});
const block=[row(3,3),row(4,2),row(5,1)].map((e,i)=>({id:'w'+i,sessions:[{dayId:'d1',exercises:[e]}]}));
const e=i=>block[i].sessions[0].exercises[0];
test('later-week steppers preserve anchor-relative changes and explicit non-overlapping scope',()=>{
    let ds=putProgramDraft([],block,block[0],'d1',e(0),{sets:4,rir:2},'Curl');
    assert.equal(draftTarget(ds[0],block,block[1],e(1)).sets,5);
    ds=putProgramDraft(ds,block,block[1],'d1',e(1),{sets:6,rir:2},'Curl');
    assert.equal(ds.length,1);assert.equal(ds[0].weekId,'w0');
    assert.deepEqual(block.map((w,i)=>draftTarget(ds[0],block,w,e(i)).sets),[5,6,7]);
    assert.deepEqual(block.map((w,i)=>draftTarget(ds[0],block,w,e(i)).rir),[3,2,1]);
    ds=changeDraftScope(ds,block,ds[0],'week');
    ds=putProgramDraft(ds,block,block[2],'d1',e(2),{sets:4},'Curl');
    assert.equal(ds.length,2);assert.equal(ds[1].scope,'week');
    assert.equal(draftEntry(ds,block,block[1],'d1','slot'),undefined);
    assert.equal(changeDraftScope(ds,block,ds[0],'block'),null);
    assert.equal(draftCovers({...ds[0],weekId:'missing'},block[1],block),false);
    assert.equal(draftTarget(ds[1],block,block[2],row(5,1,'replacement')),null);
    console.log('M3E_PROGRAM_DRAFT_SCOPES',JSON.stringify({relative:true,independent:true,overlapRefused:true,missingAnchorRefused:true,replacedSlotRefused:true}));
});
test('reviewed edit diff binds exact day, week, slot, method and rest; source guards reject changed selection',()=>{
    const q={weekId:'w0',dayId:'d1',slotId:'slot',sets:4,reps:[8,12],rir:2,method:'dynamic'};
    const st={operation:'edit_program_prescription',prescriptionEdit:q};
    const diff={kind:'program_prescription',weekId:q.weekId,dayId:q.dayId,slotId:q.slotId,from:{method:'double'},to:{sets:4,reps:[8,12],rir:2,method:'dynamic'}};
    assert.equal(exactProgramEditDiff(diff,st),true);
    assert.equal(exactProgramEditDiff({...diff,dayId:'d2'},st),false);
    assert.equal(exactProgramEditDiff({...diff,to:{...diff.to,method:'double'}},st),false);
    const rest={operation:'edit_program_rest',restEdit:{weekId:'w0',dayId:'d1',slotId:'slot',restSeconds:120}};
    assert.equal(exactProgramEditDiff({kind:'program_rest',weekId:'w0',dayId:'d1',slotId:'slot',to:120},rest),true);
    assert.equal(exactProgramEditDiff({kind:'program_rest',weekId:'w1',dayId:'d1',slotId:'slot',to:120},rest),false);
    const src={planId:'p1',planRevision:2,workspaceRevision:5};
    const s={workspaceRevision:5,view:{plan:{id:'p1',revision:2}}};
    assert.equal(programDraftSourceMatches(s,src),true);
    for(const x of [{...s,workspaceRevision:6},{...s,selectionLocked:true},{...s,view:{plan:{id:'p2',revision:2}}},{...s,view:{plan:{id:'p1',revision:3}}}])
        assert.equal(programDraftSourceMatches(x,src),false);
    console.log('M3E_PROGRAM_EXACT_EDIT_IDENTITY',JSON.stringify({day:true,week:true,method:true,rest:true,staleRefused:true,selectionRefused:true}));
});

test('review preview exposes phase-specific exact requests, floors and unavailable rows without implying acceptance',()=>{
    const phaseBlock=block.map((w,i)=>({...w,absoluteWeek:i+1,phase:i===2?'intensification':'hypertrophy_accumulation'}));
    const ds=putProgramDraft([],phaseBlock,phaseBlock[0],'d1',e(0),{sets:4,rir:0,rest:120},'Curl');
    const preview=programDraftPreview(ds[0],phaseBlock);
    assert.deepEqual(preview.map(w=>[w.week,w.phase,w.from.sets,w.to.sets,w.from.rir,w.to.rir,w.rirFloored]),
        [[1,'hypertrophy_accumulation',3,4,3,0,false],[2,'hypertrophy_accumulation',4,5,2,0,true],[3,'intensification',5,6,1,0,true]]);
    assert.ok(preview.every(w=>w.status==='requested'&&w.to.rest===120));
    const replaced=phaseBlock.map((w,i)=>i===2?{...w,sessions:[{dayId:'d1',exercises:[row(5,1,'replacement')]}]}:w);
    assert.equal(programDraftPreview(ds[0],replaced)[2].status,'unavailable');
    console.log('M3E_PROGRAM_PHASE_PREVIEW',JSON.stringify({weeks:3,phases:2,relative:true,floorDisclosed:true,replacedUnavailable:true,noApproval:true}));
});

test('partial saves retain only outstanding exact week-local fields, not committed relative targets',()=>{
    const ds=putProgramDraft([],block,block[0],'d1',e(0),{sets:4,rest:120,method:'dynamic'},'Curl');
    const committed=structuredClone(block);
    committed[0].sessions[0].exercises[0].sets=4;
    committed[0].sessions[0].exercises[0].prescription.restSeconds=120;
    committed[0].sessions[0].exercises[0].prescription.progressionMethod='dynamic';
    committed[1].sessions[0].exercises[0].sets=5;
    committed[1].sessions[0].exercises[0].prescription.progressionMethod='dynamic';
    const left=remainingProgramDrafts(ds,block,committed,(_,w)=>'refused '+w.id);
    assert.deepEqual(left.map(d=>[d.weekId,d.scope,d.values]),[['w1','week',{rest:120}],['w2','week',{sets:6,rest:120,method:'dynamic'}]]);
    assert.equal(draftTarget(left[0],committed,committed[1],committed[1].sessions[0].exercises[0]).sets,5);
    assert.equal(draftTarget(left[1],committed,committed[2],committed[2].sessions[0].exercises[0]).sets,6);
    assert.equal(draftTarget(left[1],committed,committed[2],row(5,1,'replacement')),null);
    const all=structuredClone(committed);all[1].sessions[0].exercises[0].prescription.restSeconds=120;
    all[2].sessions[0].exercises[0].sets=6;all[2].sessions[0].exercises[0].prescription.restSeconds=120;
    all[2].sessions[0].exercises[0].prescription.progressionMethod='dynamic';
    assert.deepEqual(remainingProgramDrafts(left,committed,all),[]);
    console.log('M3E_PROGRAM_PARTIAL_RESIDUAL',JSON.stringify({savedRemoved:true,partialFieldsRetained:true,relativeNotReapplied:true,identityProtected:true,retryClears:true}));
});

test('ordinary timing uses phase day capacity, between-set rest, aggregate changes and conservative rep duration',()=>{
    const make=(slot)=>({...row(4,2),slotId:slot,activeSeconds:35,setupSeconds:45});
    const day={dayId:'d1',exercises:[make('a'),make('b')]};
    const w={id:'w1',absoluteWeek:1,sessions:[day],audit:{days:[{dayId:'d1',seconds:970}]},
        constructionLimits:{days:[{dayId:'d1',maximumSeconds:1150}]}};
    const block=[w];
    let ds=putProgramDraft([],block,w,'d1',day.exercises[0],{rest:135},'A');
    assert.deepEqual(programDayTimePreview(w,day,block,ds,90),{baseSeconds:970,requestedSeconds:1105,maximumSeconds:1150,over:false});
    ds=putProgramDraft(ds,block,w,'d1',day.exercises[1],{rest:135},'B');
    assert.deepEqual(programDayTimePreview(w,day,block,ds,90),{baseSeconds:970,requestedSeconds:1240,maximumSeconds:1150,over:true});
    const rep=putProgramDraft([],block,w,'d1',day.exercises[0],{reps:[8,15]},'A');
    assert.equal(programDayTimePreview(w,day,block,rep,90).requestedSeconds,1006);
    assert.equal(programDayTimePreview(w,{...day,executionGroups:[{optionIds:['a','b']}]},block,ds,90).requestedSeconds,null);
    console.log('M3E_PROGRAM_PHASE_TIMING',JSON.stringify({capSeconds:1150,combinedSeconds:1240,combinedOver:true,betweenSets:true,unsupportedWithheld:true}));
});

test('Program approvals require exact operation and source, and reset requires the exact authored row and preserved rest',()=>{
    const source={workspaceRevision:9,planId:'plan',planRevision:3};
    const review={status:'operation_review',mayAutoApply:false,proposal:{operation:'reset_program_prescription',
        workspaceRevision:9,sourcePlanId:'plan',sourcePlanRevision:3,plan:{id:'plan',revision:4}}};
    assert.equal(programReviewSourceMatches(review,source,'reset_program_prescription'),true);
    for(const change of [{operation:'edit_program_rest'},{workspaceRevision:8},{sourcePlanId:'other'},
        {sourcePlanRevision:2},{plan:{id:'other',revision:4}},{plan:{id:'plan',revision:3}}])
        assert.equal(programReviewSourceMatches({...review,proposal:{...review.proposal,...change}},source,'reset_program_prescription'),false);
    assert.equal(programReviewSourceMatches({...review,mayAutoApply:true},source,'reset_program_prescription'),false);
    const q={weekId:'w1',dayId:'d1',slotId:'slot'},e=row(4,5);
    const diff={kind:'program_prescription_reset',...q,exerciseId:e.exerciseId,
        from:{sets:4,reps:[8,12],rir:5,method:'double'},restPreserved:true};
    assert.equal(exactProgramResetDiff(diff,q,e),true);
    for(const change of [{weekId:'w2'},{dayId:'other'},{slotId:'other'},{exerciseId:'other'},{restPreserved:false},
        {from:{...diff.from,rir:4}},{from:{...diff.from,reps:[8,10]}}])
        assert.equal(exactProgramResetDiff({...diff,...change},q,e),false);
    console.log('M3E_PROGRAM_REVIEW_SOURCE_FENCE',JSON.stringify({exact:true,wrongOperationRefused:true,staleRefused:true,otherPlanRefused:true,wrongRowRefused:true,restProtected:true}));
});

test('exact sandbox model preserves ordered draft scope and refuses mismatched scenario numbers or authority',()=>{
    const ds=putProgramDraft([],block,block[0],'d1',e(0),{rest:105},'Curl');
    const steps=programScenarioSteps(ds,block,{weeks:block});
    assert.deepEqual(steps.map(x=>x.restEdit.weekId),['w2','w1','w0']);
    assert.ok(steps.every(x=>x.restEdit.restSeconds===105));
    assert.equal(programScenarioSteps([{...ds[0],weekId:'missing'}],block,{weeks:block}),null);
    const source={workspaceRevision:9,planId:'p',planRevision:2};
    const changes=steps.map(s=>({kind:'program_rest',...s.restEdit,to:s.restEdit.restSeconds,previousSets:3,proposedSets:3,beforeSeconds:300,afterSeconds:330}));
    const weeks=block.map((w,i)=>({weekId:w.id,absoluteWeek:i+1,before:{workingSets:3,auditedPlannedSeconds:300,days:[{dayId:'d1',auditedPlannedSeconds:300,workingSets:3}],directMilliSets:{'direct.biceps':3000}},
        after:{workingSets:3,auditedPlannedSeconds:330,days:[{dayId:'d1',auditedPlannedSeconds:330,workingSets:3}],directMilliSets:{'direct.biceps':3000}},
        capacity:{meaning:'saved_construction_limits_not_recovery_capacity',days:[{dayId:'d1',maximumSeconds:400,beforeRemainingSeconds:100,afterRemainingSeconds:70}],direct:[{id:'direct.biceps',min:2000,preferred:3000,max:4000,before:3000,after:3000}]},
        delta:{workingSets:0,auditedPlannedSeconds:30,directMilliSets:{'direct.biceps':0}}}));
    const result={status:'program_scenario_ready',...source,mayAutoApply:false,requiresFreshReview:true,protectedWeeksUnchanged:true,
        evidence:'engine_reviewed_planned_audits',durationMeaning:'audited_plan_estimate_not_observed_duration',muscleCoverage:'audited_direct_target_ledgers_only',changes,weeks};
    assert.equal(exactProgramScenario(result,source,steps),result);
    assert.equal(exactProgramScenario({...result,approvalFingerprint:'not-authority'},source,steps),null);
    assert.equal(exactProgramScenario({...result,weeks:weeks.slice(1)},source,steps),null);
    const bad=structuredClone(result);bad.weeks[0].delta.auditedPlannedSeconds=999;
    assert.equal(exactProgramScenario(bad,source,steps),null);
    assert.equal(exactProgramScenario({...result,workspaceRevision:8},source,steps),null);
    for(const corrupt of [
        w=>delete w.delta.directMilliSets['direct.biceps'],
        w=>{w.before.directMilliSets['direct.unknown']=-1;},
        w=>{w.after.directMilliSets['fractional.biceps']=3000;},
        w=>{w.after.days[0].auditedPlannedSeconds=329;},
        w=>{w.after.days=[{dayId:'d1',auditedPlannedSeconds:165},{dayId:'d1',auditedPlannedSeconds:165}];},
        w=>{w.after.days[0].dayId='other';},
        w=>{w.before.days[0].dayId=w.after.days[0].dayId='other';}
    ]){
        const altered=structuredClone(result);corrupt(altered.weeks[0]);
        assert.equal(exactProgramScenario(altered,source,steps),null);
    }
    for(const patch of [{previousSets:4},{proposedSets:4},{beforeSeconds:299},{afterSeconds:331},{ledgerChanges:[]}]){
        const changed=structuredClone(result);Object.assign(changed.changes[0],patch);assert.equal(exactProgramScenario(changed,source,steps),null);
    }
    const forgedDose=structuredClone(result);forgedDose.weeks[0].after.workingSets=4;forgedDose.weeks[0].after.days[0].workingSets=4;forgedDose.weeks[0].delta.workingSets=1;
    assert.equal(exactProgramScenario(forgedDose,source,steps),null);
    for(const change of [w=>w.capacity.days[0].afterRemainingSeconds++,w=>w.capacity.days[0].maximumSeconds=299,
        w=>w.capacity.direct[0].max=2000,w=>w.capacity.direct[0].after=4000,w=>w.capacity.direct.push({...w.capacity.direct[0]})]){
        const altered=structuredClone(result);change(altered.weeks[0]);assert.equal(exactProgramScenario(altered,source,steps),null);
    }
    const partial=structuredClone(result);
    partial.weeks[0].before.directMilliSets['direct.triceps']=1000;
    assert.equal(exactProgramScenario(partial,source,steps),partial);
    partial.weeks[0].delta.directMilliSets['direct.triceps']=-1000;
    assert.equal(exactProgramScenario(partial,source,steps),null);
    assert.equal(exactProgramScenario({...result,muscleCoverage:'unverified'},source,steps),null);
    console.log('M3E_PREMIUM_SCENARIO_MODEL',JSON.stringify({ordered:true,scopeRefused:true,inconsistentNumbersRefused:true,approvalRefused:true,staleRefused:true}));
});
