import test from 'node:test';
import assert from 'node:assert/strict';
import {createHighVolumeOrdinaryPlan} from './high-volume-ordinary-fixture.mjs';
import {readCoachProposalLimits} from './coach-proposal-limits.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {applyProfileEvent} from './training-profile.mjs';
test('relative proposal limits derive from a real constructed program and respect favorites and permission',async()=>{
    let w=await createHighVolumeOrdinaryPlan({revision:0,plans:[]},async()=>{});
    const p=w.plans[0],week=p.weeks[0];
    assert.equal(week.audit.workingSets,120);
    const q=()=>({planId:p.id,weekId:week.id,expectedWorkspaceRevision:w.revision});
    const read=()=>readCoachProposalLimits(w,q());
    const r=read();assert.equal(r.status,'coach_proposal_limits_ready',JSON.stringify(r));
    assert.equal(r.workingSets,120);assert.equal(r.accessoryCount,26);assert.equal(r.mayAutoApply,false);assert.equal(r.limitsEnforced,false);
    assert.deepEqual(r.sizes.map(x=>x.maximumSwaps),[2,5,8]);
    const chest=r.sizes.map(x=>x.muscles.find(m=>m.muscle==='chest'));
    assert.ok(chest.every(x=>x.currentSets===16));
    assert.deepEqual(chest.map(x=>[x.minimumSets,x.maximumSets]),[[15,17],[13,19],[12,20]]);
    const fav=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'favorite',type:'exercise_favorite',previousEventId:null,
        at:Date.parse('2026-12-01T12:00Z'),value:{exerciseId:'cable_triceps',favorite:true}}});
    assert.equal(fav.status,'profile_event_ready',JSON.stringify(fav));w=fav.workspace;
    const next=read();assert.equal(next.protectedFavoriteCount,2);assert.equal(next.eligibleSwapCount,r.eligibleSwapCount-2);
    const store={read:async()=>structuredClone(w),compareAndSwap:async()=>{throw Error('read must not write')}};
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',
        clock:()=>({wallMs:Date.parse('2026-12-01T15:00Z'),elapsedMs:0,timebaseId:'limits'}),newId:()=> 'unused'});
    const before=structuredClone(w);await screen.read();const projected=await screen.readCoachProposalLimits({workspaceRevision:w.revision,weekId:week.id});
    assert.deepEqual(projected,next);assert.deepEqual(w,before);
    const damaged=structuredClone(w);damaged.plans[0].weeks[0].audit.workingSets++;
    assert.notEqual(readCoachProposalLimits(damaged,q()).status,'coach_proposal_limits_ready');
    const off=structuredClone(w);off.plans[0].continuous.permissions.volume=false;off.plans[0].continuous.permissions.exercises=false;
    const no=readCoachProposalLimits(off,q());assert.equal(no.status,'coach_proposal_limits_ready');
    assert.ok(no.sizes.every(s=>s.maximumSwaps===0&&s.muscles.every(m=>m.minimumSets===m.currentSets&&m.maximumSets===m.currentSets)));
    console.log('M3E_RELATIVE_COACH_PROPOSAL_PREVIEW',JSON.stringify({actualConstructedSets:120,accessories:r.accessoryCount,swapLimits:r.sizes.map(x=>x.maximumSwaps),chest,protectedFavorites:next.protectedFavoriteCount,readOnly:true,permissionRefusal:true,noAutoApply:true}));
});
