// Haiden, Dec 27 2026: "Yes, stop at target", and yes to "a longer workout
// always has at least as many sets as a shorter one". A day takes another
// exercise only when it brings a muscle closer to its weekly target, and a
// plan never has fewer sets, or more muscles under target, at a longer length.
import test from 'node:test';import assert from 'node:assert/strict';
import {draftOf} from './settings-sweep.mjs';
import {reviewBuilderRequest} from './builder-request.mjs';
import {planAutomaticCycle} from './automatic-intent.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
function build(c){
    const q=reviewBuilderRequest(draftOf(c));
    const r=planAutomaticCycle({...q.normalized.input,catalog:EXERCISES},{allowConstrainedReview:true});
    assert.equal(r.status,'cycle_constructed_for_review',JSON.stringify(c));
    return r;
}
const sets=r=>r.proposal.weeks.reduce((n,w)=>n+w.audit.workingSets,0);
const under=(r,by)=>r.proposal.weeks.reduce((n,w,i)=>{const actual=new Map(w.audit.ledgers.map(t=>[t.id,t.actual]));
    return n+by.proposal.weeks[i].audit.ledgers.filter(t=>/^(direct|fractional)\./.test(t.id))
        .reduce((m,t)=>m+Math.max(0,t.preferred-(actual.get(t.id)??0)),0);},0);
for(const splitDays of ['ulppl:5','upper_lower:4','full_body:3'])
    test(splitDays+': a longer workout keeps every set and target a shorter one has',{timeout:900000},()=>{
        let prev=null;
        for(const len of [45,60,75,90,120]){
            const r=build({splitDays,len});
            if(prev){
                assert.ok(sets(r)>=sets(prev.r),len+' minutes: '+sets(r)+' sets, '+prev.len+' minutes: '+sets(prev.r));
                assert.ok(under(r,r)<=under(prev.r,r),len+' minutes is further under target than '+prev.len);
            }
            prev={r,len};
        }
    });
test('ULPPL at 60 minutes adds no exercise that takes no muscle closer to its target',{timeout:900000},()=>{
    const r=build({len:60});
    // Before (Dec 26), three days took a sixth exercise for the spare
    // minutes: 72 sets in week 1, and more muscles short of target (7.7 sets
    // over the block) than now.
    assert.ok(r.proposal.weeks[0].audit.workingSets<72,String(r.proposal.weeks[0].audit.workingSets));
    assert.ok(under(r,r)<7700,String(under(r,r)));
});
test('a day too short for the main lift and the second lift builds without the second lift and says so',{timeout:900000},async()=>{
    const {randomUUID}=await import('node:crypto');
    const {createSharedEngine}=await import('./shared-host.mjs');
    // PHUL at 30 minutes: before, the power days' rows and Romanian
    // deadlifts did not fit beside bench and squat, and the plan was refused.
    const r=build({splitDays:'phul:4',len:30});
    assert.deepEqual(r.assumptions.droppedSecondLifts,['d1:barbell_row','d2:rdl']);
    const power=r.proposal.weeks[0].sessions.slice(0,2);
    assert.ok(power[0].exercises.some(e=>e.exerciseId==='barbell_bench')&&power[1].exercises.some(e=>e.exerciseId==='back_squat'),'main lifts stay');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>Date.parse('2026-12-14T15:00:00Z')});
    const v=JSON.parse(await e.call('cycleReviewFromDraft',JSON.stringify({draft:draftOf({splitDays:'phul:4',len:30})}))).result;
    assert.equal(v.status,'cycle_review_ready',JSON.stringify(v).slice(0,300));
    const notes=v.notes.filter(n=>n.rule==='SECOND_LIFT_DROPPED').map(n=>n.text);
    assert.equal(notes.length,2,JSON.stringify(v.notes));
    assert.match(notes[0],/^Day 1.*: no .*too short/);
    // The plan saves, and its rebuilds give up the same lifts.
    assert.equal(JSON.parse(await e.call('createPlanFromDraft',JSON.stringify(draftOf({splitDays:'phul:4',len:30})))).result.status,'transaction_committed');
    assert.equal(JSON.parse(await e.call('programEditor','null')).result.status,'program_editor_ready');
    // A main lift that does not fit still refuses: texas at 30 minutes.
    const q=reviewBuilderRequest(draftOf({splitDays:'texas:3',len:30}));
    const t=planAutomaticCycle({...q.normalized.input,catalog:EXERCISES},{allowConstrainedReview:true});
    assert.notEqual(t.status,'cycle_constructed_for_review');
});
