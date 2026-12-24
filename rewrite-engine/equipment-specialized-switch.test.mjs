import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {compileTechnique} from './technique-policy.mjs';
import {reviewUnstartedEquipmentSwitch,reviewEquipmentSwitchUndo} from './equipment-switch.mjs';
import {issueWorkout,reduceWorkout,restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {reviewLiveAdjustment,reviewAdaptiveRest} from './live-adjustment.mjs';
const a={slotId:'s',exerciseId:'overhead_cable_triceps',gymId:'g',equipmentInstanceId:'A',attachmentId:'rope'};
const b={...a,equipmentInstanceId:'B'};
const inv={kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5};
const newStock={kind:'exact',unit:'lb',loads:[22,37,50]};
const context=(sets,rir=2)=>({phase:'hypertrophy_accumulation',method:'double',sets,reps:[8,12],rir});
const target=(load,rir=2)=>({kind:'working',owner:'prescription',load,reps:8,rir,unit:'lb',restSeconds:90});
const command=(s,type,extra={})=>({id:'e'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra});
const apply=(s,type,extra)=>{const x=reduceWorkout(s,command(s,type,extra));assert.equal(x.status,'session_ready',JSON.stringify(x));return x.state;};
const complete=(s,i,load,reps,rir)=>apply(s,'complete',{rowId:s.rows[i].id,actual:{load,reps,rir,unit:'lb'}});
function start(extra,sets=3,load=50,rir=2){
    const issued=issueWorkout({workoutId:'w',planRevision:'p',issuedAt:1000,exercises:[{
        identity:a,unit:'lb',role:'hypertrophy_isolation',progressionContext:context(sets,rir),
        targets:Array.from({length:sets},()=>target(load,rir)),...extra}]});
    assert.equal(issued.status,'session_ready',JSON.stringify(issued));return issued.state;
}
test('unstarted amplifier equipment switch retains protocol but uses destination stock and actual final set',()=>{
    for(const type of ['myo_reps','drop_set','lengthened_partials']){
        const protocol=compileTechnique(EXERCISES.find(e=>e.id===a.exerciseId),'hypertrophy_isolation','hypertrophy_accumulation','advanced',type).proposal;
        let s=start({technique:{protocol,inventory:inv}},3,50,1);
        const original=structuredClone(s);
        const q={expectedRevision:0,slotId:'s',identity:b,inventory:newStock,calibrationLoad:50};
        assert.equal(reviewUnstartedEquipmentSwitch(s,q).reason,'UNSTARTED_NEW_EQUIPMENT_TECHNIQUE_REVIEW_REQUIRED');
        const review=reviewUnstartedEquipmentSwitch(s,{...q,allowTechnique:true});
        assert.equal(review.status,'equipment_switch_review',JSON.stringify(review));
        const event=command(s,'switch_equipment',{review,approved:true});
        s=apply(s,'switch_equipment',{review,approved:true});
        const undo=reviewEquipmentSwitchUndo(s,{expectedRevision:s.revision,slotId:'s',sourceEventId:event.id});
        const reversed=apply(s,'undo_equipment_switch',{review:undo,approved:true});
        assert.deepEqual(reversed.rows,original.rows);
        assert.deepEqual(s.issuance,original.issuance);
        for(let i=0;i<3;i++)s=complete(s,i,50,10,1);
        const extensions=s.rows.filter(r=>r.kind==='extension');
        assert.deepEqual(extensions.map(r=>r.issuedTarget.load),type==='drop_set'?[37,22]:type==='myo_reps'?[50,50,50]:[50]);
        assert.ok(extensions.every(r=>r.identity.equipmentInstanceId==='B'));
        for(const r of extensions)s=apply(s,'complete',{rowId:r.id,actual:{load:r.issuedTarget.load,reps:r.issuedTarget.reps,rir:0,unit:'lb'}});
        s=apply(s,'finish');assert.deepEqual(restoreWorkout(s).state,s);
        const receipts=workoutReceipts(s);assert.equal(receipts.receipts.length,1);
        assert.equal(receipts.receipts[0].identity.equipmentInstanceId,'B');
        assert.ok(receipts.extensionReceipts.every(r=>r.identity.equipmentInstanceId==='B'));
        let partial=complete(original,0,50,10,1);
        assert.equal(reviewUnstartedEquipmentSwitch(partial,{...q,expectedRevision:partial.revision,allowTechnique:true,allowPartial:true}).reason,
            'UNSTARTED_NEW_EQUIPMENT_TECHNIQUE_REVIEW_REQUIRED');
    }
});
test('live adjustment and adaptive rest cannot borrow matching numerical loads from another machine',()=>{
    const p={enabled:true,adaptiveRest:true,lighterLoads:true,role:'hypertrophy_isolation',method:'double',reps:[8,12],rir:2,inventory:inv};
    let s=start({livePolicy:p},4,40);
    s=complete(s,0,40,6,0);
    const stock={kind:'exact',unit:'lb',loads:[30,37.5,40,45]};
    const q={expectedRevision:s.revision,slotId:'s',identity:b,inventory:stock,calibrationLoad:40,allowPartial:true};
    assert.equal(reviewUnstartedEquipmentSwitch(s,q).reason,'EQUIPMENT_LIVE_POLICY_REVIEW_REQUIRED');
    const review=reviewUnstartedEquipmentSwitch(s,{...q,allowLiveCoaching:true});assert.equal(review.status,'equipment_switch_review',JSON.stringify(review));
    s=apply(s,'switch_equipment',{review,approved:true});
    assert.equal(reviewLiveAdjustment(s,'s').status,'live_hold');
    s=complete(s,1,40,6,0);
    assert.equal(reviewLiveAdjustment(s,'s').status,'live_hold');
    assert.equal(reviewAdaptiveRest(s,'s',s.lastEventAt).status,'rest_hold');
    s=complete(s,2,40,6,0);
    const live=reviewLiveAdjustment(s,'s');assert.equal(live.status,'live_review',JSON.stringify(live));
    assert.equal(live.advice.to.load,37.5);
    const rest=reviewAdaptiveRest(s,'s',s.lastEventAt);assert.equal(rest.status,'rest_review',JSON.stringify(rest));
    assert.deepEqual(restoreWorkout(s).state,s);
});


test('first strength-block top/backoff switch requires a new exact equipment basis and preserves prescription roles',async()=>{
    const {compileTopBackoff,reviewTopBackoff}=await import('./strength-scheme.mjs');
    const {reviewWarmups}=await import('./warmup-policy.mjs');
    const id={...a,exerciseId:'barbell_bench'},dest={...id,equipmentInstanceId:'B'};
    const scheme=compileTopBackoff({phase:'strength_accumulation',role:'primary_strength',sets:3,rir:2,experience:'advanced',week:1,weeks:4,blockId:'s1'});
    const basis={approved:true,identity:id,unit:'lb',load:100,referenceReceiptId:null};
    const original=reviewTopBackoff({scheme,inventory:inv,identity:id,basis,asOf:1000});
    const targets=original.targets.map(({position,...x})=>({...x,kind:'working',owner:'prescription',restSeconds:180}));
    const warmups=reviewWarmups({role:'primary_strength',workingTargets:targets,inventory:inv}).targets;
    const issued=issueWorkout({workoutId:'strength',planRevision:'p',issuedAt:1000,exercises:[{identity:id,unit:'lb',role:'primary_strength',strengthScheme:scheme,targets:[...warmups,...targets]}]});
    assert.equal(issued.status,'session_ready',JSON.stringify(issued));let s=issued.state;
    const inventory={kind:'grid',unit:'lb',minimum:5,maximum:100,increment:2.5};
    const q={expectedRevision:0,slotId:'s',identity:dest,inventory,allowWarmups:true,allowRampResize:true,allowTopBackoff:true,
        strengthBasis:{...basis,identity:dest,load:80}};
    assert.equal(reviewUnstartedEquipmentSwitch(s,{...q,strengthBasis:basis}).reason,'NEW_TOP_BACKOFF_BASIS_REVIEW_REQUIRED');
    assert.equal(reviewUnstartedEquipmentSwitch(s,{...q,calibrationLoad:80}).reason,'NEW_TOP_BACKOFF_BASIS_REVIEW_REQUIRED');
    const review=reviewUnstartedEquipmentSwitch(s,q);assert.equal(review.status,'equipment_switch_review',JSON.stringify(review));
    assert.equal(review.topBackoffAware,true);s=apply(s,'switch_equipment',{review,approved:true});
    assert.deepEqual(s.issuance,issued.state.issuance);
    const work=s.rows.filter(r=>r.kind==='working');
    assert.deepEqual(work.map(r=>r.issuedTarget.load),[80,70,70]);
    assert.deepEqual(work.map(r=>r.issuedTarget.strengthSetKind),['top','backoff','backoff']);
    assert.deepEqual(work.map(r=>r.issuedTarget.reps),scheme.rows.map(r=>r.reps[0]));
    assert.deepEqual(work.map(r=>r.issuedTarget.rir),scheme.rows.map(r=>r.rir));
    for(const r of s.rows)s=apply(s,'complete',{rowId:r.id,actual:{load:r.issuedTarget.load,reps:r.issuedTarget.reps,rir:r.issuedTarget.rir,unit:'lb'}});
    s=apply(s,'finish');assert.deepEqual(restoreWorkout(s).state,s);
    const result=workoutReceipts(s);assert.equal(result.receipts.length,1);
    assert.deepEqual(result.receipts[0].identity,dest);assert.deepEqual(result.receipts[0].strengthScheme,scheme);
    assert.deepEqual(result.receipts[0].sets.map(r=>r.load),[80,70,70]);
    const prior=result.receipts[0];
    const next=issueWorkout({...issued.state.issuance,workoutId:'return-strength',issuedAt:s.finishedAt+1000});
    assert.equal(next.status,'session_ready');
    const request={...q,strengthBasis:undefined,historyReceipt:prior,expectedRevision:0};
    // A new block is not an automatic progression exposure. Require
    // an exact, history-bound destination basis for this boundary.
    assert.equal(reviewUnstartedEquipmentSwitch(next.state,request).reason,'CHANGED_STRENGTH_CURVE_REVIEW_REQUIRED');
    const accepted={...request,strengthBasis:{...q.strengthBasis,referenceReceiptId:prior.receiptId}};
    const reviewed=reviewUnstartedEquipmentSwitch(next.state,accepted);
    assert.equal(reviewed.status,'equipment_switch_review',JSON.stringify(reviewed));
    assert.equal(reviewed.referenceId,prior.receiptId);
    assert.deepEqual(reviewed.targets.filter(t=>t.target.kind==='working').map(t=>t.target.load),[80,70,70]);
    assert.deepEqual(restoreWorkout(apply(next.state,'switch_equipment',{review:reviewed,approved:true})).state.rows.filter(r=>r.kind==='working').map(r=>r.identity),[dest,dest,dest]);
    assert.equal(reviewUnstartedEquipmentSwitch(next.state,{...accepted,strengthBasis:{...accepted.strengthBasis,referenceReceiptId:null}}).reason,'NEW_TOP_BACKOFF_BASIS_REVIEW_REQUIRED');
    assert.equal(reviewUnstartedEquipmentSwitch(next.state,{...accepted,strengthBasis:{...accepted.strengthBasis,load:100}}).reason,'TOP_SET_CAPACITY_REVIEW_REQUIRED');
    const corrupt=structuredClone(prior);corrupt.sets[1].pain=true;
    assert.equal(reviewUnstartedEquipmentSwitch(next.state,{...accepted,historyReceipt:corrupt}).reason,'EXISTING_EQUIPMENT_HISTORY_REQUIRES_SPECIALIZED_REVIEW');
});
