import {brachialisCurl,curlShare} from './curl-bias.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSharedEngine} from './shared-host.mjs';
import {reviewBuilderRequest} from './builder-request.mjs';
import {EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';
import {catalogExerciseEligible} from './catalog-contract.mjs';

test('assisted bodyweight choices require permission even when a machine is selected',()=>{
    for(const id of ['assisted-chinup','assisted-pullup','assisted-dip']){
        const available=allow=>catalogExerciseEligible(EXERCISE_MAP.get(id),new Set(['assisted','machine']),allow,new Set());
        assert.equal(available(true),true);
        assert.equal(available(false),false);
    }
});
test('75-minute ULPPL credit review agrees across draft, choices, selected plan and cold replay',async()=>{
    let i=0;
    const config={today:'2026-12-27',newId:()=>'review-'+(++i)};
    let host=await createSharedEngine(config);
    async function read(name,arg){
        const r=JSON.parse(await host.call(name,JSON.stringify(arg)));
        assert.equal(r.saved,undefined);
        assert.equal(r.error,undefined);
        return r.result;
    }
    const draft={state:{kind:0,goal:0,exp:2,split:'ulppl',days:5,len:75,
        mus:{chest:1,biceps:1,triceps:1,forearms:1,traps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',barbellCap:1,allowBodyweight:false,allowSupersets:false}};
    const a=await read('creditReviewFromDraft',draft);
    assert.equal(a.status,'credit_review_ready');
    assert.equal(a.weeks.length,4);
    const finalWeek=a.weeks.at(-1);
    assert.ok(finalWeek.sessionFit.some(d=>d.exerciseCount===9&&d.withinTime&&d.limit===4500));
    assert.ok(finalWeek.directTargets.some(t=>t.additionalWholeSets>0));
    assert.ok(finalWeek.sessionFit.every(d=>d.seconds<=4500));
    const doses=r=>r.weeks.map(w=>w.muscles);
    assert.deepEqual(doses(await read('creditReviewFromChoices',reviewBuilderRequest(draft).choices)),doses(a));
    const noTrap=structuredClone(draft);
    delete noTrap.state.mus.traps;
    const comparison=await read('compareDraftCredits',{before:noTrap,after:draft});
    assert.equal(comparison.status,'credit_comparison_ready',JSON.stringify(comparison).slice(0,200));
    assert.equal(comparison.weeks.length,4);
    for(const [i,w] of comparison.weeks.entries()){
        const t=w.changes.find(c=>c.muscle==='traps');
        assert.equal(t.to,a.weeks[i].muscles.traps.direct);
        assert.equal(t.delta,t.actions.reduce((n,r)=>n+r.to-r.from,0));
    }
    const saved=JSON.parse(await host.call('createPlanFromDraft',JSON.stringify(draft)));
    assert.equal(saved.result.status,'transaction_committed');
    const live=await read('planCreditReview');
    assert.deepEqual(doses(live),doses(a));
    host=await createSharedEngine({...config,raw:saved.saved});
    assert.deepEqual(await read('planCreditReview'),live);
    const plan=await read('planWeeks');
    for(const [i,w] of plan.weeks.entries()){
        const review=live.weeks[i];
        assert.equal(w.days.length,5);
        assert.equal(review.unknown.length,0);
        assert.ok(review.hasDirectFloors);
        assert.equal(review.lifts.reduce((n,e)=>n+e.sets,0),w.planned);
        for(const d of w.days){
            assert.ok(d.minutes>0&&d.minutes<=75);
            const ex=review.lifts.filter(x=>x.dayId===d.dayId).map(x=>EXERCISE_MAP.get(x.exerciseId));
            assert.equal(ex.length,d.lifts);
            assert.ok(ex.filter(x=>x.flags.barbell).length<=1);
            assert.ok(!ex.some(x=>x.id.startsWith('assisted-')||x.flags.bodyweight||x.equipment.includes('bodyweight')));
        }
    }
});

import {reviewTrapAllocation} from './automatic-intent.mjs';
test('a trap preference cannot buy a better block total with a worse week or another exercise',()=>{
    const cycle=(a,b,c=3)=>({status:'cycle_constructed_for_review',proposal:{weeks:[a,b].map(n=>({
        phase:'hypertrophy_accumulation',blockId:'a',audit:{status:'pass'},sessions:[{dayId:'d1',
            exercises:['machine-shrug','kelso-shrug','db_curl'].map((exerciseId,i)=>({exerciseId,slotId:String(i),sets:[n,7-n,c][i]}))}]
    }))}});
    const review=(x,y,c)=>reviewTrapAllocation(cycle(3,3),cycle(x,y,c),'elevation');
    assert.equal(review(2,5).reason,'WEEKLY_DOSE_CHANGED');
    assert.equal(review(4,5,2).reason,'OTHER_WORK_CHANGED');
    assert.equal(review(3,3).reason,'NO_GAIN');
    assert.equal(review(4,5).gain,3);
    assert.equal(reviewTrapAllocation(cycle(4,5),cycle(3,3),'retraction').gain,3);
});
test('opt-in elevation preserves direct work, fits the cap and survives a cold reopen',async()=>{
    let i=0;
    const config={today:'2026-12-27',newId:()=>'traps-'+(++i)};
    let host=await createSharedEngine(config);
    const call=async(name,arg)=>JSON.parse(await host.call(name,JSON.stringify(arg)));
    const draft={state:{kind:0,goal:0,exp:2,split:'ulppl',days:5,len:75,
        mus:{chest:1,biceps:1,triceps:1,forearms:1,traps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',barbellCap:1,allowBodyweight:false,allowSupersets:false}};
    const original=(await call('creditReviewFromDraft',draft)).result;
    draft.adv.trapEmphasis='invalid';
    assert.equal(reviewBuilderRequest(draft).reason,'FOCUSED_TRAP_HYPERTROPHY_REQUIRED');
    draft.adv.trapEmphasis='elevation';
    assert.equal(reviewBuilderRequest(draft).normalized.preferences.trapEmphasis,'elevation');
    const saved=await call('createPlanFromDraft',draft);
    assert.equal(saved.result.status,'transaction_committed',JSON.stringify(saved.result).slice(0,180));
    host=await createSharedEngine({...config,raw:saved.saved});
    const actual=(await call('planCreditReview')).result;
    assert.deepEqual(actual.weeks.map(w=>w.directByAction.traps.shrug),[3,4,4,5]);
    for(const [j,w] of actual.weeks.entries()){
        assert.deepEqual(w.muscles,original.weeks[j].muscles);
        assert.equal(w.directByAction.traps.scapular_retraction,2);
    }
    for(const w of (await call('planWeeks')).result.weeks)
        assert.ok(w.days.length===5&&w.days.every(d=>d.minutes>0&&d.minutes<=75));
});

import {regions,matches,prioritize} from './regional-allocation.mjs';
test('each regional preference has a qualifying catalog entry and distinct actions stay separate',()=>{
    for(const [m,keys] of Object.entries(regions))for(const k of keys)
        assert.ok([...EXERCISE_MAP.keys()].some(id=>matches(id,m,k)),m+'/'+k);
    for(const [m,k,yes,no] of [
        ['biceps','neutral','hammer','reverse-curl'],['chest','incline','incline_db_press','db-bench'],
        ['calves','knee_bent','seated-calf','standing_calf'],['triceps','overhead','oh-cable-ext','rope-pushdown'],
        ['hamstrings','hip_flexed','seated_leg_curl','lying-curl'],['back','lats','lat-pulldown','machine-shrug']
    ]){
        assert.ok(matches(yes,m,k),yes);
        assert.ok(!matches(no,m,k),no);
    }
});
test('adding a priority protects prior direct work and exposes constrained tradeoffs',async()=>{
    const draft={state:{mus:{biceps:1},len:60}};
    const make=(curl,bench,shrug)=>({status:'operation_review',screen:{workspaceRevision:1},proposal:{plan:{weeks:[{
        phase:'hypertrophy_accumulation',weekInBlock:1,audit:{ledgers:[{id:'direct.chest',min:7000}]},
        sessions:[{dayId:'d1',exercises:[['db_curl',curl],['db-bench',bench],['machine-shrug',shrug]].filter(x=>x[1])
            .map(([exerciseId,sets])=>({slotId:exerciseId,exerciseId,sets}))}]
    }]}}});
    const run=(candidate,minimum={})=>prioritize({draft,add:['traps'],minimum},async d=>d===draft?make(6,10,0):candidate);
    assert.equal((await run(make(5,10,3))).reason,'NO_VERIFIED_FIT');
    assert.equal((await run(make(6,7,3))).reason,'NO_VERIFIED_FIT');
    assert.equal((await run(make(6,10,3),{traps:4})).reason,'NO_VERIFIED_FIT');
    const result=await run(make(6,9,3));
    assert.equal(result.status,'priority_proposal');
    assert.equal(result.losses[0].delta,-1);
    assert.equal(draft.state.mus.traps,undefined);
});
test('regional review is read-only and its returned draft replays after save',async()=>{
    let i=0;
    const config={today:'2026-12-27',newId:()=>'region-'+(++i)};
    let host=await createSharedEngine(config);
    const call=async(name,arg)=>JSON.parse(await host.call(name,JSON.stringify(arg)));
    const draft={state:{kind:0,goal:0,exp:2,split:'ulppl',days:5,len:75,
        mus:{chest:1,biceps:1,triceps:1,forearms:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',barbellCap:1,allowBodyweight:false,allowSupersets:false}};
    const proposal=await call('reviewPriorityChange',{draft,focus:{biceps:'neutral'}});
    assert.equal(proposal.saved,undefined);
    assert.equal(proposal.result.status,'priority_proposal');
    assert.equal(proposal.result.losses.length,0);
    assert.ok(proposal.result.actions.every(a=>a.to>a.from));
    const saved=await call('createPlanFromDraft',proposal.result.draft);
    assert.equal(saved.result.status,'transaction_committed');
    host=await createSharedEngine({...config,raw:saved.saved});
    const actual=(await call('planCreditReview')).result;
    for(const [i,w] of actual.weeks.entries())
        assert.equal(w.lifts.reduce((n,e)=>n+(matches(e.exerciseId,'biceps','neutral')?e.sets:0),0),proposal.result.actions[i].to);
    for(const w of (await call('planWeeks')).result.weeks)assert.ok(w.days.every(d=>d.minutes<=75));
});

import {priorityOptions} from './regional-allocation.mjs';
test('duration alternatives retain the original comparison and only rotate named priorities',async()=>{
    const draft={state:{mus:{biceps:1,chest:1},days:1,len:60}};
    const request={draft,add:['traps'],rotate:['biceps'],minutes:[75,65,70,70]};
    const seen=[];
    const review=async d=>{
        const {mus,len}=d.state;
        seen.push(len);
        const rows=[['db_curl',mus.traps&&len<70?8:10],['db-bench',10],['machine-shrug',mus.traps?3:0]];
        return {status:'operation_review',screen:{workspaceRevision:1},proposal:{plan:{weeks:[{
            phase:'hypertrophy_accumulation',weekInBlock:1,
            audit:{status:'pass',days:[{dayId:'d1',seconds:len*60}],ledgers:[{id:'direct.biceps',min:7000}]},
            sessions:[{dayId:'d1',exercises:rows.filter(x=>x[1]).map(([exerciseId,sets])=>({slotId:exerciseId,exerciseId,sets}))}]
        }]}}};
    };
    const result=await priorityOptions(request,review);
    assert.equal(result.current.reason,'NO_VERIFIED_FIT');
    assert.deepEqual(result.alternatives.map(x=>x.minutes),[65,70]);
    assert.equal(result.alternatives[1].timing.maximumSeconds,4200);
    assert.equal(result.rotation.blocks[1].draft.state.mus.biceps,undefined);
    assert.equal(result.rotation.losses[0].delta,-2);
    assert.equal(result.rotation.blocks[0].draft.state.mus.biceps,1);
    assert.equal(draft.state.len,60);
    assert.equal(seen.includes(75),false);
    assert.equal((await priorityOptions({...request,minutes:[61]},review)).reason,'INVALID_PRIORITY_OPTIONS');
    assert.equal((await priorityOptions({...request,minimum:{biceps:10}},review)).rotation.reason,'NO_VERIFIED_FIT');
    const stale=await priorityOptions(request,async d=>{
        const x=await review(d);
        if(d.state.len===65)x.screen.workspaceRevision++;
        return x;
    });
    assert.equal(stale.reason,'WORKSPACE_CHANGED');
    assert.equal(stale.rotation,undefined);
});

test('a shorter tradeoff stays visible while the search continues to a lossless option',async()=>{
    const draft={state:{mus:{chest:1},days:1,len:60}};
    const r=await priorityOptions({draft,add:['traps'],minutes:[65,70,75]},async d=>{
        const {mus,len}=d.state;
        const rows=[['db_curl',mus.traps&&len<70?8:10],['db-bench',10],['machine-shrug',mus.traps&&len>60?3:0]];
        return {status:'operation_review',screen:{workspaceRevision:1},proposal:{plan:{weeks:[{
            phase:'hypertrophy_accumulation',weekInBlock:1,
            audit:{status:'pass',days:[{dayId:'d1',seconds:len*60}],ledgers:[{id:'direct.biceps',min:7000}]},
            sessions:[{dayId:'d1',exercises:rows.filter(x=>x[1]).map(([exerciseId,sets])=>({slotId:exerciseId,exerciseId,sets}))}]
        }]}}};
    });
    assert.deepEqual(r.alternatives.map(x=>[x.minutes,x.protectAll]),[[65,false],[70,true]]);
    let id=0;const host=await createSharedEngine({today:'2026-12-27',newId:()=>'options-'+(++id)});
    const response=JSON.parse(await host.call('reviewPriorityOptions',JSON.stringify({
        draft:{...draft,lifts:{bench:{on:true,imp:'priority'}}},rotate:['chest'],add:['traps']})));
    assert.equal(response.saved,undefined);
    assert.equal(response.result.reason,'PRIORITY_LIFT_PROTECTED');
});

import {auditConstructedWeek} from './construct-week.mjs';
import {reallocateWeek} from './weekly-reallocation.mjs';
test('a surplus set can move across days only under the clock, joint, recovery and ownership limits',()=>{
    const ids=['machine-lat-raise','chest-supported-lat-raise','bent-db-pullover'];
    const contract={
        days:['upper','pull'].map(id=>({id,overheadSeconds:0,maximumSeconds:1200,maxVisits:4,maxBarbellVisits:0})),
        targets:['direct.side_delts','direct.lats','window.pull'].map((id,i)=>({id,min:i===2?0:2000,
            preferred:[6000,3000,0][i],weight:2,max:i===2?3000:9000})),
        options:ids.map((exerciseId,i)=>({id:exerciseId,exerciseId,dayId:i===2?'pull':'upper',barbell:false,
            minimumVisitSets:2,maximumSets:5,requiredSets:0,setupSeconds:20,activeSeconds:40,restSeconds:80,
            credits:i===2?{'direct.lats':1000,'window.pull':1000}:{'direct.side_delts':1000}}))
    };
    const rows=ids.map((optionId,i)=>({optionId,sets:[4,3,2][i]}));
    const audit=auditConstructedWeek(contract,rows);
    assert.equal(audit.status,'pass');
    const initial={status:'constructed_for_review',proposal:{rows,audit}};
    const policy={roster:rows.map(r=>[r.optionId,r.sets]).sort(),reserve:{},focus:['lats'],blocked:[]};
    const catalog=ids.map(id=>EXERCISE_MAP.get(id));
    const run=()=>reallocateWeek(contract,initial,catalog,policy);
    const improved=run();
    assert.equal(improved.proposal.audit.workingSets,9);
    assert.equal(improved.proposal.audit.ledgers.find(x=>x.id==='direct.lats').actual,3000);
    assert.equal(improved.proposal.audit.days[1].seconds,300);
    contract.days[1].maximumSeconds=299;
    assert.equal(run(),initial);
    contract.days[1].maximumSeconds=300;
    contract.targets[2].max=2000;
    assert.equal(run(),initial);
    contract.targets[2].max=3000;
    policy.blocked=['lats'];
    assert.equal(run(),initial);
    policy.blocked=[];
    contract.options[2].balanceProtected=true;
    assert.equal(run(),initial);
    contract.options[2].balanceProtected=false;
    catalog[2]={...catalog[2],fatigue:{...catalog[2].fatigue,elbow:8}};
    assert.equal(run(),initial);
    assert.equal(rows[2].sets,2);
});
test('weekly optimization improves 75-minute direct work, stays read-only and survives cold replay',async()=>{
    let i=0;
    const config={today:'2026-12-27',newId:()=>'week-'+(++i)};
    let host=await createSharedEngine(config);
    const call=async(name,arg)=>JSON.parse(await host.call(name,JSON.stringify(arg)));
    const draft={state:{kind:0,goal:0,exp:2,split:'ulppl',days:5,len:75,
        mus:{chest:1,biceps:1,triceps:1,forearms:1,traps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',barbellCap:1,allowBodyweight:false,allowSupersets:false}};
    const response=await call('reviewWeeklyOptimization',{draft});
    assert.equal(response.saved,undefined);
    const r=response.result;
    assert.equal(r.status,'weekly_optimization_proposal');
    assert.ok(r.timing.flat().every(d=>d.withinTime));
    assert.equal(r.comparison.weeks[3].changes.find(c=>c.muscle==='lats').delta,1);
    assert.equal(r.edits.reduce((n,e)=>n+e.to-e.from,0),0);
    const held=await call('reviewWeeklyOptimization',{draft,blocked:['lats','biceps']});
    assert.equal(held.result.status,'weekly_optimization_held');
    const saved=await call('createPlanFromDraft',r.draft);
    assert.equal(saved.result.status,'transaction_committed');
    host=await createSharedEngine({...config,raw:saved.saved});
    const actual=(await call('planCreditReview')).result;
    assert.deepEqual(actual.weeks.map(w=>w.sessionFit),r.timing);
    assert.equal(actual.weeks[3].muscles.lats.direct,12);
    assert.equal(actual.weeks[3].muscles.traps.direct,7);
});

test('a low saved readiness check-in blocks weekly increases before construction',async()=>{
    let id=0;
    const host=await createSharedEngine({today:'2026-12-27',newId:()=>'low-'+(++id)});
    const call=async(name,arg)=>JSON.parse(await host.call(name,JSON.stringify(arg)));
    assert.equal((await call('checkIn',{feel:'beat_up'})).result.status,'checkin_saved');
    const r=await call('reviewWeeklyOptimization',{draft:{}});
    assert.equal(r.saved,undefined);
    assert.equal(r.result.reason,'LOW_READINESS');
});

function exchangeFixture(spec,goals){
    const options=spec.map(([dayId,exerciseId,m,sets,max],i)=>({id:'s'+i,exerciseId,dayId,
        minimumVisitSets:2,maximumSets:max,requiredSets:0,barbell:false,
        setupSeconds:20,activeSeconds:40,restSeconds:80,credits:{['direct.'+m]:1000}}));
    const rows=spec.flatMap((x,i)=>x[3]?[{optionId:'s'+i,sets:x[3]}]:[]);
    const contract={options,days:[...new Set(options.map(o=>o.dayId))].map(id=>({id,maximumSeconds:2000,
        maxVisits:5,maxBarbellVisits:0,overheadSeconds:0})),
        targets:Object.entries(goals).map(([m,n])=>({id:'direct.'+m,min:2000,preferred:n*1000,max:15000,weight:2}))};
    const policy={roster:rows.map(r=>[r.optionId,r.sets]).sort(),reserve:{},blocked:[],focus:['lats']};
    const catalog=options.map(o=>EXERCISE_MAP.get(o.exerciseId));
    const run=()=>{
        const audit=auditConstructedWeek(contract,rows);
        assert.equal(audit.status,'pass');
        return reallocateWeek(contract,{status:'constructed_for_review',proposal:{rows,audit}},catalog,policy);
    };
    return {run,policy,contract,rows};
}

test('three days can exchange two sets atomically when the target day is full',()=>{
    const {run,policy,contract,rows}=exchangeFixture([
        ['A','machine-lat-raise','side_delts',5,5],
        ['B','reverse-wrist-curl','forearms',2,3],
        ['C','cable-wrist-curl','forearms',3,3],
        ['C','bent-db-pullover','lats',2,3]
    ],{side_delts:4,forearms:5,lats:3});
    contract.days[2].maximumSeconds=480;
    const r=run();
    assert.deepEqual(r.proposal.rows.map(x=>x.sets),[4,3,2,3]);
    assert.deepEqual(r.evidence.weeklyReallocation.map(x=>x.step),[0,0]);
    assert.equal(r.proposal.audit.days[2].seconds,480);
    assert.deepEqual(rows.map(x=>x.sets),[5,2,3,2]);
    policy.blocked=['forearms'];
    assert.equal(run().evidence,undefined);
    policy.blocked=[];
    policy.regional=['forearms'];
    assert.equal(run().evidence,undefined);
    policy.regional=[];
    contract.days[1].maximumSeconds=299;
    assert.equal(run().evidence,undefined);
});

test('replace a repeated isolation with a complementary eligible lift only when the whole dose fits',()=>{
    const {run,policy,contract,rows}=exchangeFixture([
        ['A','machine-lat-raise','side_delts',2,2],
        ['A','cable-y-raise','side_delts',4,4],
        ['A','neutral_pulldown','lats',2,2],
        ['B','machine-lat-raise','side_delts',4,4],
        ['A','bent-db-pullover','lats',0,3]
    ],{side_delts:8,lats:4});
    const r=run();
    assert.equal(r.evidence.weeklyReallocation[0].replacement,true);
    assert.equal(r.proposal.rows[0].optionId,'s4');
    assert.equal(rows[0].optionId,'s0');
    assert.deepEqual(r.proposal.audit.ledgers.map(t=>t.actual),[4000,8000]);
    policy.blocked=['chest'];
    assert.equal(run().evidence,undefined);
    policy.blocked=[];
    contract.options[0].balanceProtected=true;
    assert.equal(run().evidence,undefined);
    contract.options[0].balanceProtected=false;
    contract.days[0].maximumSeconds=r.proposal.audit.days[0].seconds;
    contract.options[4].setupSeconds++;
    assert.equal(run().evidence,undefined);
    contract.options[4].setupSeconds--;
    contract.options[3].exerciseId='cable-y-raise';
    assert.equal(run().evidence,undefined);
});

import {optimizeDraftWeek} from './regional-allocation.mjs';
test('review discloses a verified swap and holds unexplained roster changes',async()=>{
    const {run,contract,rows}=exchangeFixture([
        ['A','machine-lat-raise','side_delts',2,2],
        ['A','cable-y-raise','side_delts',4,4],
        ['A','neutral_pulldown','lats',2,2],
        ['B','machine-lat-raise','side_delts',4,4],
        ['A','bent-db-pullover','lats',0,3]
    ],{side_delts:8,lats:4});
    const result=run();
    const review=draft=>{
        const changed=draft.adv?.allocation?.weekly;
        const selected=changed?result.proposal.rows:rows;
        const sessions=contract.days.map(({id})=>({dayId:id,exercises:selected.flatMap(r=>{
            const o=contract.options.find(x=>x.id===r.optionId);
            return o.dayId===id?[{slotId:o.id,exerciseId:o.exerciseId,sets:r.sets}]:[];
        })}));
        const week={phase:'hypertrophy_accumulation',weekInBlock:1,sessions,audit:auditConstructedWeek(contract,selected),evidence:changed?result.evidence:{}};
        return {status:'operation_review',screen:{workspaceRevision:1},proposal:{plan:{weeks:[week],preferences:{minutes:60}}}};
    };
    const proposal=await optimizeDraftWeek({draft:{}},review);
    assert.equal(proposal.status,'weekly_optimization_proposal');
    assert.equal(proposal.edits[0].replacementExerciseId,'bent-db-pullover');
    const draft={state:{mus:{lats:1},len:60}};
    const recovered=await prioritize({draft,minimum:{lats:4}},d=>
        d===draft||d.adv?.allocation?.weekly?review(d):{status:'operation_unresolved'});
    assert.equal(recovered.redistributed,true);
    assert.equal(recovered.edits[0].replacementExerciseId,'bent-db-pullover');
    delete result.evidence;
    assert.equal((await optimizeDraftWeek({draft:{}},review)).reason,'NO_SAFE_WEEKLY_EXCHANGE');
});

test('two replacements can release grip capacity while retaining the compound and all direct floors',()=>{
    const {run,contract,policy,rows}=exchangeFixture([
        ['A','neutral_pulldown','lats',2,2],
        ['A','machine-lat-raise','side_delts',2,2],
        ['A','cable-y-raise','side_delts',4,4],
        ['A','machine-curl','biceps',2,2],
        ['B','machine-curl','biceps',4,4],
        ['B','machine-lat-raise','side_delts',4,4],
        ['C','neutral_pulldown','lats',2,2],
        ['A','bent-db-pullover','lats',0,2],
        ['A','rope-hammer-curl','biceps',0,2]
    ],{side_delts:8,lats:4,biceps:8});
    const r=run();
    assert.deepEqual(r.proposal.rows.slice(0,2).map(x=>x.optionId),['s7','s8']);
    assert.equal(r.proposal.audit.workingSets,20);
    const changes=r.evidence.weeklyReallocation;
    assert.deepEqual(changes.map(x=>x.step),[0,0]);
    assert.ok(changes.some(x=>x.fromCompound&&!x.toCompound));
    assert.equal(rows[0].optionId,'s0');
    policy.blocked=['chest'];
    assert.equal(run().evidence,undefined);
    policy.blocked=[];
    contract.options[0].requiredSets=2;
    assert.equal(run().evidence,undefined);
    contract.options[0].requiredSets=0;
    contract.days[0].maximumSeconds=r.proposal.audit.days[0].seconds;
    contract.options[7].setupSeconds++;
    assert.equal(run().evidence,undefined);
});

test('a new direct exposure requires a gap on both sides and room in the recovery ledger',async()=>{
    const {run,contract,policy,rows}=exchangeFixture([
        ['A','machine-lat-raise','side_delts',2,2],
        ['A','cable-y-raise','side_delts',4,4],
        ['B','machine-lat-raise','side_delts',4,4],
        ['C','neutral_pulldown','lats',2,2],
        ['D','reverse-wrist-curl','forearms',2,2],
        ['A','bent-db-pullover','lats',0,2]
    ],{side_delts:8,lats:4,forearms:2});
    const move=run().evidence.weeklyReallocation[0];
    assert.deepEqual(move.addedExposure,['lats']);
    const r=run();
    let previous='reverse-wrist-curl';
    const review=draft=>{
        const changed=draft.adv?.allocation?.weekly;
        const selected=changed?r.proposal.rows:rows;
        const sessions=contract.days.map(({id})=>({dayId:id,exercises:selected.flatMap(row=>{
            const o=contract.options.find(x=>x.id===row.optionId);
            return o.dayId===id?[{slotId:o.id,exerciseId:o.exerciseId,sets:row.sets}]:[];
        })}));
        const week={phase:'hypertrophy_accumulation',weekInBlock:2,sessions,
            audit:auditConstructedWeek(contract,selected),evidence:changed?r.evidence:{}};
        const first={phase:week.phase,weekInBlock:1,sessions:[{dayId:'D',exercises:[
            {slotId:'previous',exerciseId:previous,sets:2}]}],
            audit:{days:[{dayId:'D',seconds:300}],ledgers:[{id:'direct.lats',min:0}]}};
        return {status:'operation_review',screen:{workspaceRevision:1},proposal:{plan:{weeks:[first,week],preferences:{minutes:60}}}};
    };
    const preview=await optimizeDraftWeek({draft:{}},review);
    assert.deepEqual(preview.edits[0].addedExposure,['lats']);
    previous='neutral_pulldown';
    assert.equal((await optimizeDraftWeek({draft:{}},review)).reason,'NO_SAFE_WEEKLY_EXCHANGE');
    const [a,b,c,d]=contract.days;
    contract.days=[a,c,b,d];
    assert.equal(run().evidence,undefined);
    contract.days=[a,b,d,c];
    assert.equal(run().evidence,undefined);
    contract.days=[a,b,c,d];
    policy.blocked=['lats'];
    assert.equal(run().evidence,undefined);
    policy.blocked=[];
    contract.targets.push({id:'window.recovery',min:0,max:3000,preferred:0,weight:1});
    for(const i of [3,5])contract.options[i].credits['window.recovery']=1000;
    assert.equal(run().evidence,undefined);
});

test('a compound can replace an isolation only with spare joint capacity and available secondary muscles',()=>{
    const {run,contract,policy}=exchangeFixture([
        ['A','machine-lat-raise','side_delts',2,2],
        ['A','cable-y-raise','side_delts',4,4],
        ['A','bent-db-pullover','lats',2,2],
        ['B','machine-lat-raise','side_delts',4,4],
        ['B','machine-curl','biceps',4,4],
        ['A','neutral_pulldown','lats',0,2]
    ],{side_delts:8,lats:4,biceps:4});
    const swap=run().evidence.weeklyReallocation[0];
    assert.equal(swap.fromCompound,false);
    assert.equal(swap.toCompound,true);
    policy.blocked=['biceps'];
    assert.equal(run().evidence,undefined);
    policy.blocked=[];
    contract.options[5].balanceOnly=true;
    assert.equal(run().evidence,undefined);
});

import {fitCalendar,recoveryClock,flexibleCurlStart} from './timed-calendar.mjs';
test('offset-aware end-to-start hours include history, spring clock change, time caps and fixed days',()=>{
    const day=dayId=>({dayId,exercises:[{exerciseId:'machine-curl'}]});
    const plan={preferences:{minutes:60},weeks:[{sessions:[day('d1'),day('d2')],
        audit:{days:['d1','d2'].map(dayId=>({dayId,seconds:3600}))}}]};
    const clock=recoveryClock({},Date.parse('2027-03-12T05:00Z'));
    const input={anchorDate:'2027-03-13',minimumHours:12,byMuscle:{biceps:23},
        windows:['2027-03-13T09:00-05:00','2027-03-14T09:00-04:00','2027-03-15T09:00-04:00']
            .map(start=>({start,minutes:60}))};
    const fixed={d1:0,d2:1};
    const refused=fitCalendar(plan,input,clock,fixed);
    assert.equal(refused.detail.hours,22);
    assert.equal(refused.reason,'RECOVERY_HOURS_SHORT');
    const shifted=fitCalendar(plan,input,clock);
    assert.deepEqual(shifted.offsets,{d1:0,d2:2});
    assert.equal(shifted.timeline[1].gaps[0].hours,46);
    assert.deepEqual(shifted.frequency[0].biceps,{directDays:2,secondaryOnlyDays:0});
    const indirect=structuredClone(plan);
    indirect.weeks[0].sessions[0].exercises[0].exerciseId='neutral_pulldown';
    assert.deepEqual(fitCalendar(indirect,input,clock).frequency[0].biceps,{directDays:1,secondaryOnlyDays:1});
    assert.equal(fitCalendar(indirect,input,clock,fixed).detail.muscle,'biceps');
    input.windows[2].minutes=59;
    assert.equal(fitCalendar(plan,input,clock).status,'calendar_review_held');
    input.windows[2].minutes=60;
    input.windows[1].dayIds=['d1'];
    clock.ends.set('biceps',Date.parse('2027-03-12T16:00Z'));
    const logged=fitCalendar(plan,input,clock);
    assert.deepEqual(logged.offsets,{d1:1,d2:2});
    assert.equal(logged.timeline[0].gaps[0].source,'logged');
    input.windows[1].start='2027-03-14T09:00';
    assert.equal(fitCalendar(plan,input,clock).reason,'INVALID_AVAILABILITY');
});

test('an uneven window can move a set to the same lift on a longer day at unchanged weekly volume',()=>{
    const {run,policy,rows}=exchangeFixture([
        ['A','machine-curl','biceps',4,5],
        ['B','machine-curl','biceps',2,5]
    ],{biceps:6});
    policy.seconds={A:300,B:300};
    assert.deepEqual(run().proposal.rows.map(r=>r.sets),[3,3]);
    policy.seconds.B=299;
    assert.equal(run().evidence,undefined);
    assert.deepEqual(rows.map(r=>r.sets),[4,2]);
});

test('calendar review persists selected weekdays, rejects stale availability and retains 75 minute volume gains',async()=>{
    let n=0,now=Date.parse('2026-12-27T00:00Z');
    const config={today:'2026-12-27',newId:()=>'calendar-'+(++n),now:()=>now};
    let host=await createSharedEngine(config);
    const call=async(name,value={})=>JSON.parse(await host.call(name,JSON.stringify(value)));
    const draft={state:{kind:0,goal:0,exp:2,split:'ulppl',days:5,len:75,
        mus:{chest:1,biceps:1,triceps:1,forearms:1,traps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',barbellCap:1,allowBodyweight:false,allowSupersets:false}};
    const availability={anchorDate:'2026-12-28',minimumHours:18,windows:Array.from({length:28},(_,i)=>({
        start:new Date(Date.UTC(2026,11,28+i,16)).toISOString().slice(0,16)+'Z',minutes:75}))};
    const response=await call('reviewWeeklyOptimization',{draft,availability});
    assert.equal(response.saved,undefined);
    const result=response.result;
    assert.equal(result.status,'weekly_optimization_proposal');
    assert.equal(result.calendar.timeline.length,20);
    assert.ok(result.calendar.timeline.every(d=>d.seconds<=4500&&d.gaps.every(g=>g.hours>=g.required)));
    now=Date.parse(result.calendar.timeline[0].start)+1;
    const stale=await call('createPlanFromDraft',result.draft);
    assert.equal(stale.result.status,'calendar_review_held');
    assert.equal(stale.saved,undefined);
    now=Date.parse('2026-12-27T00:00Z');
    const saved=await call('createPlanFromDraft',result.draft);
    assert.equal(saved.result.status,'transaction_committed');
    host=await createSharedEngine({...config,raw:saved.saved});
    const schedule=(await call('schedule')).result;
    assert.equal(schedule.fixed,true);
    assert.deepEqual(schedule.upcoming.map(x=>x.date),result.calendar.timeline.slice(0,8).map(x=>x.start.slice(0,10)));
    assert.equal((await call('planCreditReview')).result.weeks[3].muscles.lats.direct,12);
});

import {muscleDecision} from './observed-volume.mjs';
import {blocksTrainingIncrease,frequencyDecision,frequencyOptions} from './frequency-review.mjs';
test('poor recovery takes precedence over sparse performance data for whole-week trials',()=>{
    const decide=(weeks,recovery)=>muscleDecision({weeks,trend:'progress',feedback:{recovery,discomfort:'none'}});
    for(const weeks of [0,1,4]){
        const decision=decide(weeks,'poor');
        assert.equal(decision.reason,'RECOVERY_LIMITED');
        assert.equal(decision.delta,0);
        assert.equal([decide(4,'adequate'),decision].some(blocksTrainingIncrease),true);
        assert.equal(blocksTrainingIncrease(decide(weeks,'adequate')),false);
    }
    assert.equal(decide(1,'unknown').reason,'COLLECT_MATCHED_EXPOSURES');
    assert.equal(decide(4,'adequate').reason,'KEEP_PRODUCTIVE_DOSE');
});

test('frequency trials separate distribution, recovery, progress and sparse history',()=>{
    const row={history:[8,8,8,8],weeks:4,trend:'plateau',action:'hold',reason:'REVIEW_STABLE_PLATEAU'};
    const feedback={recovery:'adequate',discomfort:'none',availableTime:true};
    const history=Array.from({length:4},()=>({directDays:2,setsByDay:[4,4],shortestGapHours:37}));
    assert.equal(frequencyDecision(row,history,feedback,false).proposedDays,3);
    assert.equal(frequencyDecision({...row,weeks:3},history,feedback,false).action,'hold');
    assert.equal(frequencyDecision({...row,trend:'progress'},history,feedback,false).action,'keep');
    assert.equal(frequencyDecision(row,history,feedback,true).action,'hold');
    history[0].setsByDay=[3,3];
    assert.equal(frequencyDecision(row,history,feedback,false).action,'hold');
    history[0].setsByDay=[4,4];
    history.at(-1).setsByDay=[5,3];
    assert.equal(frequencyDecision(row,history,feedback,false).action,'rebalance');
    const miss=frequencyDecision({...row,repeatedMiss:true},history,{...feedback,recovery:'poor'},false);
    assert.equal(miss.action,'review_spacing');
    assert.ok(miss.trialGapHours>37);
    const {run,policy}=exchangeFixture([['A','machine-curl','biceps',5,5],['B','machine-curl','biceps',3,5]],{biceps:8});
    policy.balance='biceps';
    assert.deepEqual(run().proposal.rows.map(x=>x.sets),[4,4]);
    policy.blocked=['biceps'];
    assert.equal(run().evidence,undefined);
});

test('compare approved splits only after the current split fails, never at another muscle’s expense',async()=>{
    const target='direct.biceps',draft={state:{kind:0,goal:0,split:'current'}};
    const row={target,action:'hold',history:[8],frequency:{action:'spread',proposedDays:3,history:[{setsByDay:[4,4]}]}};
    const evidence={status:'adaptive_week_ready',workspaceRevision:1,blockComplete:true,split:'current',rows:[row]};
    const review=async ({state:{split}})=>{
        const doses=split==='current'?[4,4,0]:[3,3,2];
        const sessions=doses.map((sets,i)=>({dayId:'d'+i,exercises:[
            {slotId:'chest'+i,exerciseId:'db-bench',sets:split==='loss'?2:3},
            ...(sets?[{slotId:'arm'+i,exerciseId:'machine-curl',sets}]:[])]}));
        const audit={days:sessions.map(s=>({dayId:s.dayId,seconds:1800})),ledgers:[{id:target,min:6000}]};
        return {status:'operation_review',screen:{workspaceRevision:1},proposal:{plan:{preferences:{minutes:45},weeks:[{sessions,audit}]}}};
    };
    const run=()=>frequencyOptions({target,draft,splits:['loss','fit'],schedule:()=>{}},evidence,review,
        async ({draft})=>({draft,calendar:{}}));
    const result=await run();
    assert.equal(result.split,'fit');
    assert.deepEqual(result.attempts.map(x=>x.split),['current','loss']);
    evidence.stale=true;
    assert.equal((await run()).reason,'RECOVERY_FIRST');
    evidence.stale=false;
    evidence.workspaceRevision++;
    assert.equal((await run()).reason,'WORKSPACE_CHANGED');
    evidence.workspaceRevision--;
    // A new draft could itself be below what the athlete has sustained.
    evidence.rows.push({target:'direct.chest',action:'hold',frequency:{action:'keep',
        history:Array.from({length:4},()=>({setsByDay:[5,5]}))}});
    assert.equal((await run()).attempts.at(-1).reason,'OBSERVED_VOLUME_LOSS');
    const chest=evidence.rows.at(-1);
    // One unusually light week cannot reset a sustained ten-set dose.
    chest.frequency.history[0].setsByDay=[4,4];
    assert.equal((await run()).attempts.at(-1).reason,'OBSERVED_VOLUME_LOSS');
    // A single high week does not establish a ten-set requirement either.
    chest.frequency.history[1].setsByDay=[4,5];
    chest.frequency.history[2].setsByDay=[5,4];
    assert.equal((await run()).split,'fit');
    evidence.rows.pop();
    evidence.blockComplete=false;
    assert.equal((await run()).reason,'NO_VERIFIED_FREQUENCY_FIT');
});

test('frequency review redistributes tied peaks before considering another day',async()=>{
    const target='direct.biceps',draft={state:{kind:0,goal:0,split:'current'}};
    const row={target,history:[10,10,10,10],weeks:4,trend:'plateau',action:'hold',reason:'REVIEW_STABLE_PLATEAU'};
    const history=row.history.map(()=>({directDays:3,setsByDay:[4,4,2]}));
    row.frequency=frequencyDecision(row,history,{recovery:'adequate',discomfort:'none',availableTime:true},false);
    assert.equal(row.frequency.action,'rebalance');
    const evidence={status:'adaptive_week_ready',workspaceRevision:1,blockComplete:true,split:'current',rows:[row]};
    const review=async d=>{
        const sessions=(d.doses??[4,4,2]).map((sets,i)=>({dayId:'d'+i,exercises:[
            {slotId:'arm'+i,exerciseId:'machine-curl',sets}]}));
        const audit={days:sessions.map(s=>({dayId:s.dayId,seconds:1800})),ledgers:[{id:target,min:6000}]};
        return {status:'operation_review',screen:{workspaceRevision:1},proposal:{plan:{preferences:{minutes:45},weeks:[{sessions,audit}]}}};
    };
    const run=doses=>frequencyOptions({target,draft,schedule:()=>{}},evidence,review,
        async()=>({draft:{...draft,doses},calendar:{}}));
    assert.deepEqual((await run([4,3,3])).summary.setsByDay,[4,3,3]);
    for(const doses of [[2,4,4],[5,3,2],[4,3,2]])
        assert.equal((await run(doses)).reason,'NO_VERIFIED_FREQUENCY_FIT');
});

test('balance two full days with one audited exchange, respecting recovery and visit limits',()=>{
    const {run,policy,contract,rows}=exchangeFixture([
        ['A','machine-curl','biceps',5,5],['B','machine-curl','biceps',3,5],
        ['A','cable-wrist-curl','forearms',3,5],['B','cable-wrist-curl','forearms',5,5]
    ],{biceps:8,forearms:8});
    policy.balance='biceps';
    for(const day of contract.days)day.maximumSeconds=840;
    const r=run();
    assert.deepEqual(r.proposal.rows.map(x=>x.sets),[4,4,4,4]);
    assert.deepEqual(r.evidence.weeklyReallocation.map(x=>x.step),[0,0]);
    assert.deepEqual(r.proposal.audit.days.map(x=>x.seconds),[840,840]);
    policy.blocked=['forearms'];
    assert.equal(run().evidence,undefined);
    policy.blocked=[];
    contract.options[1].maximumSets=3;
    assert.equal(run().evidence,undefined);
    assert.deepEqual(rows.map(x=>x.sets),[5,3,3,5]);
});
import {createMemoryWorkspaceStore} from './shared-host.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {reviewExerciseCredit,reviewPlanCredits} from './muscle-credit-review.mjs';
test('generated ULPPL trial keeps all four weeks within the available time and preserves direct work',async()=>{
    let i=0;
    const now=Date.parse('2026-12-27T00:00Z');
    const store=await createMemoryWorkspaceStore(null,()=>{});
    await store.initializeEmpty({accepted:true});
    const session=createTrainingScreenSession(createBrowserTrainingController(store),{
        today:()=>'2026-12-27',clock:()=>({wallMs:now,timebaseId:'trial',elapsedMs:now}),newId:()=>'trial-'+(++i)});
    const reviews=new Map();
    const review=async draft=>{
        if(reviews.has(draft))return reviews.get(draft);
        const {choices:q,normalized:n}=reviewBuilderRequest(draft),screen=await session.read();
        assert.ok(n);
        const r=await session.reviewCreatePlan({workspaceRevision:screen.workspaceRevision,operation:n.operation??q.operation,
            preferences:n.preferences,kind:n.kind,input:n.input,configuration:n.configuration,calendar:n.calendar});
        reviews.set(draft,{...r,screen});
        return reviews.get(draft);
    };
    const draft={state:{kind:0,goal:0,exp:2,split:'ulppl',days:5,len:120,
        mus:{chest:1,biceps:1,triceps:1,forearms:1,traps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',barbellCap:1,allowBodyweight:false,allowSupersets:false}};
    const availability={anchorDate:'2026-12-28',minimumHours:18,windows:Array.from({length:28},(_,i)=>({
        start:new Date(Date.UTC(2026,11,28+i,16)).toISOString().slice(0,16)+'Z',minutes:120}))};
    const clock=recoveryClock(await store.read(),now);
    const schedule=(plan,draft)=>{
        const calendar=fitCalendar(plan,availability,clock);
        return calendar.status==='calendar_fit'?{calendar,draft}:calendar;
    };
    const original=await review(draft);
    const before=await store.read();
    const target='direct.traps';
    const history=Array.from({length:4},()=>({directDays:2,setsByDay:[2,5]}));
    const row={target,history:[7,7,7,7],weeks:4,trend:'plateau',action:'hold',reason:'REVIEW_STABLE_PLATEAU'};
    row.frequency=frequencyDecision(row,history,{recovery:'adequate',availableTime:true,discomfort:'none'},false);
    const evidence={status:'adaptive_week_ready',workspaceRevision:before.revision,blockComplete:true,split:'ulppl',rows:[row]};
    const result=await frequencyOptions({draft,target,schedule,splits:['ppl']},evidence,review,optimizeDraftWeek);
    // Re-pinned Dec 30: with a trap focus and an Upper day of 90 minutes or
    // more beside Pull, traps already train on Upper and Pull (Haiden's Dec 30
    // pick), so a third trap day has nothing to add and the trial is held.
    const weeks=d=>reviewPlanCredits(d.proposal.plan).weeks;
    const traps=w=>{
        const days=new Map();
        for(const l of w.lifts)if(reviewExerciseCredit(l.exerciseId).proposed.traps===1)
            days.set(l.dayId,(days.get(l.dayId)??0)+l.sets);
        return [...days.values()].sort((a,b)=>a-b);
    };
    assert.equal(result.status,'frequency_review_held',JSON.stringify(result.attempts));
    assert.equal(result.mayAutoApply,false);
    assert.ok(weeks(original).every(w=>traps(w).length===2));
    // The existing curl on the shorter first day is already at its visit limit.
    const short={...draft,state:{...draft.state,len:75}};
    const arm={...row,target:'direct.biceps',history:[12,12,12,12]};
    arm.frequency=frequencyDecision(arm,history.map(h=>({...h,setsByDay:[5,7]})),
        {recovery:'adequate',availableTime:true,discomfort:'none'},false);
    const shortReview={draft:short,target:arm.target,schedule,splits:['pplul']};
    const fit=await frequencyOptions(shortReview,{...evidence,rows:[arm]},review,optimizeDraftWeek);
    assert.equal(fit.status,'frequency_proposal',JSON.stringify(fit.attempts));
    assert.equal(fit.split,'ulppl');
    assert.deepEqual(fit.attempts,[]);
    assert.deepEqual(fit.alternatives,[]);
    assert.equal(fit.calendar.timeline.length,20);
    assert.ok(fit.calendar.timeline.every(d=>d.seconds<=4500&&d.gaps.every(g=>g.hours>=g.required)));
    // Re-pinned Dec 30 (main's engine, Haiden's Dec 29 picks and abs on two
    // days, wrist curls resting a minute): was 130, 136, 140, 148.
    assert.deepEqual(fit.summary.weeklySets,[131,135,140,147]);
    const old=weeks(await review(short)),next=weeks(await review(fit.draft));
    for(const [i,w] of next.entries()){
        assert.equal(w.sessionFit.reduce((n,d)=>n+d.workingSets,0),fit.summary.weeklySets[i]);
        const direct=w.lifts.filter(l=>reviewExerciseCredit(l.exerciseId).proposed.biceps===1);
        assert.deepEqual(['d1','d4'].map(day=>direct.filter(l=>l.dayId===day).reduce((n,l)=>n+l.sets,0)),[6,6]);
        assert.ok(direct.every(l=>l.sets<=5));
        for(const [m,x] of Object.entries(old[i].muscles))
            assert.equal(w.muscles[m]?.direct??0,x.direct,m);
    }
    // Protecting the displaced pullover must still force review of the
    // alternative and a hold if neither roster can be verified.
    const held=await frequencyOptions({...shortReview,blocked:['lats']},
        {...evidence,rows:[arm]},review,optimizeDraftWeek);
    assert.equal(held.reason,'NO_VERIFIED_FREQUENCY_FIT');
    assert.deepEqual(held.attempts.map(a=>a.split),['ulppl','pplul']);
    assert.equal(held.attempts[0].reason,'DISTRIBUTION_OR_COVERAGE');
    assert.deepEqual(await store.read(),before);
});

test('a capped curl can share its day with a second lift without dropping displaced work',()=>{
    const {run,policy,contract,rows}=exchangeFixture([
        ['A','machine-curl','biceps',5,5],['A','cable-wrist-curl','forearms',2,5],
        ['A','reverse-wrist-curl','forearms',3,5],['B','hammer','biceps',4,5],
        ['B','cross-hammer','biceps',3,5],['B','cable-wrist-curl','forearms',2,5],
        ['A','preacher_curl','biceps',0,5]
    ],{biceps:12,forearms:7});
    policy.balance='biceps';
    const result=run();
    assert.deepEqual(result.proposal.rows.map(r=>[r.optionId,r.sets]),
        [['s0',4],['s6',2],['s2',3],['s3',3],['s4',3],['s5',4]]);
    assert.deepEqual(result.evidence.weeklyReallocation.map(e=>e.step),[0,0,0]);
    assert.deepEqual(result.proposal.audit.ledgers.map(x=>x.actual),[12000,7000]);
    assert.deepEqual(rows.map(x=>x.sets),[5,2,3,4,3,2]);
    // The following week inherited the new identity but generated a
    // different count. Rebuild only when the prior edit accounts for it.
    const generated=structuredClone(result);
    generated.proposal.rows[1].sets=3;
    generated.proposal.audit=auditConstructedWeek(contract,generated.proposal.rows);
    assert.equal(generated.proposal.audit.status,'pass');
    delete generated.evidence;
    const replay=prior=>reallocateWeek(contract,generated,contract.options.map(o=>EXERCISE_MAP.get(o.exerciseId)),policy,prior);
    const prior=result.evidence.weeklyReallocation;
    assert.equal(replay(prior),generated);
    contract.options[6].retained=true;
    assert.equal(replay(undefined),generated);
    assert.equal(replay([{...prior[0],exerciseId:'machine-curl'}]),generated);
    assert.deepEqual(replay(prior).proposal.rows,result.proposal.rows);
    policy.seconds={B:result.proposal.audit.days[1].seconds-1};
    assert.equal(replay(prior),generated);
    delete policy.seconds;
    contract.options[6].retained=false;
    policy.blocked=['forearms'];
    assert.equal(run().evidence,undefined);
    policy.blocked=[];
    policy.regional=['biceps'];
    assert.equal(run().evidence,undefined);
    policy.regional=[];
    // With the lower original grip peak this exchange would overload day B.
    rows[2].sets=2;
    policy.roster[2][1]=2;
    assert.equal(run().evidence,undefined);
    rows[2].sets=3;
    policy.roster[2][1]=3;
    contract.options[1].retained=true;
    assert.equal(run().evidence,undefined);
    contract.options[1].retained=false;
    contract.days[1].maximumSeconds=result.proposal.audit.days[1].seconds-1;
    assert.equal(run().evidence,undefined);
});

test('three coordinated replacements must jointly fit grip, setup time and direct floors',()=>{
    const {run,contract,policy,rows}=exchangeFixture([
        ['A','neutral_pulldown','lats',2,2],
        ['A','machine-lat-raise','side_delts',2,2],
        ['A','cable-y-raise','side_delts',4,4],
        ['A','machine-curl','biceps',2,2],
        ['B','machine-curl','biceps',4,4],
        ['B','machine-lat-raise','side_delts',4,4],
        ['C','neutral_pulldown','lats',2,2],
        ['A','bent-db-pullover','lats',0,2],
        ['A','rope-hammer-curl','biceps',0,2],
        ['A','machine-ext','triceps',2,2],
        ['B','machine-ext','triceps',4,4],
        ['A','cable_triceps','triceps',0,2]
    ],{side_delts:8,lats:4,biceps:8,triceps:6});
    const original=structuredClone(rows);
    contract.days[0].maximumSeconds=1140;
    contract.options[7].setupSeconds=30;
    contract.options[11].setupSeconds=10;
    const r=run();
    assert.deepEqual(r.evidence?.weeklyReallocation.map(x=>x.step),[0,0,0]);
    assert.deepEqual(r.proposal.audit.ledgers.map(x=>x.actual),[8000,4000,8000,6000]);
    assert.equal(r.proposal.audit.days[0].seconds,1140);
    assert.equal(r.proposal.audit.workingSets,26);
    contract.options[11].setupSeconds++;
    assert.equal(run().evidence,undefined);
    contract.options[11].setupSeconds--;
    policy.blocked=['triceps'];
    assert.equal(run().evidence,undefined);
    policy.blocked=[];
    contract.options[9].balanceProtected=true;
    assert.equal(run().evidence,undefined);
    assert.deepEqual(rows,original);
});

import {programOptions} from './program-options.mjs';

test('program comparison catches elapsed workload across the phase boundary and preserves specialization',async()=>{
    const now=Date.parse('2026-12-27T00:00Z'),clock=recoveryClock({},now);
    const input={anchorDate:'2026-12-28',minimumHours:18,windows:[0,5,7,12].map(i=>({
        start:new Date(Date.UTC(2026,11,28+i,16)).toISOString().slice(0,16)+'Z',minutes:60}))};
    const draft={state:{kind:1,goal:2,split:'upper_lower',days:2,len:60},lifts:{}};
    const review=async({state:{split}})=>{
        const weeks=['hypertrophy_accumulation','strength_accumulation'].map((phase,i)=>{
            const counts=i&&split==='stacked'?[4,2]:[2,4];
            const sessions=counts.map((sets,j)=>({dayId:'d'+(j+1),exercises:[
                {slotId:'curl'+j,exerciseId:i&&split==='lost'?'machine-shrug':'machine-curl',sets},
                {slotId:'wrist'+j,exerciseId:'cable-wrist-curl',sets:6-sets},
                {slotId:'bench'+j,exerciseId:'db-bench',sets:2,prescription:{role:'primary_strength',
                    reps:i&&split==='changed'?3:5}}]}));
            const audit={status:'pass',days:sessions.map(s=>({dayId:s.dayId,seconds:split==='short'?3540:3600})),
                ledgers:[{id:'direct.biceps',min:0,preferred:6000}]};
            return {phase,weekInBlock:1,sessions,audit};
        });
        return {status:'operation_review',screen:{workspaceRevision:1},
            proposal:{plan:{preferences:{split,minutes:60,focus:['biceps']},weeks}}};
    };
    const schedule=(plan,draft,inspect)=>{
        const calendar=fitCalendar(plan,input,clock,null,inspect);
        return calendar.status==='calendar_fit'?{calendar,draft}:calendar;
    };
    const run=()=>programOptions({draft,splits:['stacked','lost','changed','short'],schedule},review);
    const result=await run();
    assert.equal(result.changed,false);
    assert.deepEqual(result.attempts.map(x=>x.reason),['WORKLOAD_LIMIT','DIRECT_VOLUME_LOSS','MAIN_LIFT_CHANGED']);
    assert.equal(result.calendar.workload[72].elbow,16);
    assert.equal(result.calendar.workload[168].elbow,16);
    assert.deepEqual(result.summary.weeks.map(w=>w.focusSets.biceps),[6,6]);
    assert.equal(result.alternatives[0].split,'short');
    input.windows[0].minutes=59;
    const shorter=await run();
    assert.equal(shorter.summary.split,'short');
    assert.equal(shorter.changed,true);
    assert.equal(shorter.mayAutoApply,false);
    assert.equal(shorter.calendar.timeline[0].seconds,3540);
    input.byMuscle={biceps:48};
    assert.equal((await run()).reason,'NO_VERIFIED_PROGRAM_FIT');
});

test('calendar keeps shortened peak days in order without accepting an unrelated split',()=>{
    const clock=recoveryClock({},Date.parse('2026-12-27T00:00Z'));
    const input={anchorDate:'2026-12-28',minimumHours:18,windows:Array.from({length:14},(_,i)=>({
        start:new Date(Date.UTC(2026,11,28+i,16)).toISOString().slice(0,16)+'Z',minutes:60}))};
    const week=(phase,ids)=>({phase,sessions:ids.map(dayId=>({dayId,exercises:[{exerciseId:'machine-curl'}]})),
        audit:{days:ids.map(dayId=>({dayId,seconds:3600}))}});
    const plan={preferences:{minutes:60},weeks:[week('strength_accumulation',['d1','d2','d3']),week('peak',['d1','d3'])]};
    const check=()=>fitCalendar(plan,input,clock,{d1:0,d2:2,d3:5});
    assert.equal(check().timeline.at(-1).start,input.windows[12].start);
    for(const ids of [['d3','d1'],['d1','d4'],['d1','d1'],[]]){
        plan.weeks[1]=week('peak',ids);
        assert.equal(check().reason,'CHANGING_SPLIT_REQUIRES_REVIEW');
    }
    plan.weeks[1]=week('strength_accumulation',['d1','d3']);
    assert.equal(check().reason,'CHANGING_SPLIT_REQUIRES_REVIEW');
});

test('six-week powerbuilding calendar compares full constructions and restores the three-day peak',async()=>{
    let i=0;
    const config={today:'2026-12-27',newId:()=>'program-'+(++i),now:()=>Date.parse('2026-12-27T00:00Z')};
    let host=await createSharedEngine(config);
    const call=async(name,arg={})=>JSON.parse(await host.call(name,JSON.stringify(arg)));
    const availability={anchorDate:'2026-12-28',minimumHours:18,windows:Array.from({length:42},(_,j)=>({
        start:new Date(Date.UTC(2026,11,28+j,16)).toISOString().slice(0,16)+'Z',minutes:90}))};
    const draft={state:{kind:1,goal:2,exp:2,split:'ulppl',days:5,len:90,mus:{biceps:1,chest:1}},
        blocks:['hypertrophy_accumulation','strength_accumulation','peak'].map(phase=>({phase,weeks:2})),
        adv:{allowSupersets:false,barbellCap:2,allowBodyweight:false}};
    const {result:r,saved}=await call('reviewWeeklyOptimization',{draft,availability,splits:['pplul']});
    assert.equal(saved,undefined);
    assert.equal(r.status,'calendar_optimization_proposal',r.reason);
    assert.equal(r.mayAutoApply,false);
    assert.equal(r.changed,false);
    assert.equal(r.attempts[0].reason,'WEEKLY_VOLUME_CHANGED');
    // Re-pinned Dec 30 (main's engine, Haiden's Dec 29 picks and abs on two
    // days): 100 and 113 building sets, were 97 and 112.
    assert.deepEqual(r.summary.weeks.map(w=>w.sets),[100,113,63,63,34,6]);
    assert.equal(r.calendar.timeline.length,28);
    assert.deepEqual(r.calendar.timeline.slice(-3).map(x=>x.dayId),['d1','d2','d5']);
    assert.ok(r.calendar.timeline.every(d=>d.seconds<=5400&&d.gaps.every(g=>g.hours>=g.required)));
    const accepted=await call('createPlanFromDraft',r.draft);
    assert.equal(accepted.result.status,'transaction_committed');
    host=await createSharedEngine({...config,raw:accepted.saved});
    const credit=(await call('planCreditReview')).result;
    assert.equal(credit.weeks.length,6);
    for(const [j,w] of credit.weeks.entries()){
        const summary=r.summary.weeks[j];
        assert.equal(w.phase,summary.phase);
        assert.equal(w.lifts.reduce((n,l)=>n+l.sets,0),summary.sets);
        for(const m of ['chest','biceps'])assert.equal(w.muscles[m]?.direct??0,summary.focusSets[m]);
    }
});

import {auditProgram,CORE_RULES} from './program-audit.mjs';
import {BUILDER_SPLITS} from './browser-builder-choices.mjs';

test('reserved Full Body Patterns lifts stay unique under high-volume session construction',async()=>{
    let id=0;
    const host=await createSharedEngine({today:'2026-12-28',newId:()=>'patterns-'+(++id)});
    for(const days of BUILDER_SPLITS.full_body_patterns){
        const draft={state:{kind:0,goal:0,exp:2,split:'full_body_patterns',days,len:90,
            mus:{chest:1,biceps:1,triceps:1}},adv:{blockWeeks:4,volumeApproach:'high_volume',
            allowBodyweight:false,allowSupersets:false}};
        const q=reviewBuilderRequest(draft);
        assert.equal(q.status,'builder_request_ready');
        const {result,saved}=JSON.parse(await host.call('auditPlanFromChoices',JSON.stringify(q.choices)));
        assert.equal(saved,undefined);
        assert.equal(result.weeks.length,4);
        assert.deepEqual(result.violations.filter(v=>CORE_RULES.includes(v.rule)),[],String(days));
        for(const w of result.weeks){
            assert.equal(w.days.length,days);
            for(const d of w.days){
                assert.ok(d.minutes>0&&d.minutes<=90);
                assert.equal(new Set(d.lifts.map(e=>e.exerciseId)).size,d.lifts.length);
            }
        }
    }
});

test('time audit uses each week and the tightest applicable cap and requires unique timing',()=>{
    const limit=maximumSeconds=>({dayId:'d1',maximumSeconds});
    const week=(cap,seconds)=>({phase:'peak',constructionLimits:{days:[limit(cap)]},
        sessions:[{dayId:'d1',exercises:[{exerciseId:'machine-curl',sets:2}]}],
        audit:{days:[{dayId:'d1',seconds}]}});
    const plan={preferences:{minutes:75},weeks:[week(3000,3000),week(4800,4500),week(2700,2701),week(5000,4501)]};
    const timing=limits=>auditProgram(plan,[EXERCISE_MAP.get('machine-curl')],{limits}).violations
        .filter(x=>['DAY_OVER_TIME','DAY_TIMING_UNVERIFIED'].includes(x.rule)).map(x=>[x.week,x.rule]);
    assert.deepEqual(timing(),[[3,'DAY_OVER_TIME'],[4,'DAY_OVER_TIME']]);
    plan.weeks[0].audit.days=[];
    plan.weeks[2].audit.days.push({dayId:'d1',seconds:2400});
    assert.deepEqual(timing([limit(3600)]),[[1,'DAY_TIMING_UNVERIFIED'],[2,'DAY_OVER_TIME'],
        [3,'DAY_TIMING_UNVERIFIED'],[4,'DAY_OVER_TIME']]);
});

test('priority reconstruction keeps the full block, separated exposures and hard session caps',async()=>{
    let id=0;
    const host=await createSharedEngine({today:'2026-12-28',newId:()=>'focus-'+(++id)});
    for(const [split,days,muscle,original] of [
        ['bro',5,'chest',[111,117,122,130]],['bro',6,'chest',[121,128,134,140]],
        ['ppla',4,'chest',[109,114,119,127]],['ppl',4,'biceps',[106,111,115,119]],
        // Dec 30: PHAT weeks run 118-127 sets with abs on two days and lats at
        // the audit's ceiling (chest stays over its target); pinned two below.
        ['phat',5,'chest',[116,116,119,120,124,125]]
    ]){
        const draft={state:{kind:0,goal:0,exp:2,split,days,len:90,mus:{chest:1,biceps:1,triceps:1}},
            adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false}};
        const q=reviewBuilderRequest(draft);
        const {result}=JSON.parse(await host.call('auditPlanFromChoices',JSON.stringify(q.choices)));
        assert.deepEqual(result.violations,[],split+days);
        assert.equal(result.weeks.length,original.length);
        for(const [i,w] of result.weeks.entries()){
            const m=w.muscles[muscle];
            assert.ok(m.sets>=m.range.target&&m.directDays>=2);
            assert.ok(w.total>=original[i]+2);
            assert.ok(w.days.every(d=>d.minutes<=90));
            const direct=new Set(m.lifts.filter(l=>l.direct).map(l=>l.dayId));
            for(let j=0;j<days;j++)if(direct.has('d'+(j+1))&&direct.has('d'+((j+1)%days+1))){
                // PHAT already has its two programmed pressing days across the boundary.
                assert.ok(split==='phat'&&j===days-1);
            }
        }
    }
});

test('tight three-day blocks preserve the original work and report any remaining priority gaps',async()=>{
    let id=0;
    const host=await createSharedEngine({today:'2026-12-28',newId:()=>'tight-'+(++id)});
    for(const [split,totals] of [['ppl',[102,106,109,111]],['custom',[97,105,106,106]]]){
        const q=reviewBuilderRequest({state:{kind:0,goal:0,exp:2,split,days:3,len:90,
            mus:{chest:1,biceps:1,triceps:1}},adv:{blockWeeks:4,volumeApproach:'high_volume',
            allowBodyweight:false,allowSupersets:false}});
        const {result}=JSON.parse(await host.call('auditPlanFromChoices',JSON.stringify(q.choices)));
        assert.equal(result.weeks.length,4);
        assert.deepEqual(result.violations.map(v=>[v.rule,v.muscle,v.week]),split==='custom'?[]:
            [1,2].map(i=>['WEEK_FOCUS_BELOW_TARGET','biceps',i]));
        assert.equal(result.weeks[0].muscles.chest.sets,split==='custom'?13:12.5);
        for(const [i,w] of result.weeks.entries()){
            assert.ok(w.total>=totals[i]&&w.days.every(d=>d.minutes<=90));
            assert.ok(w.muscles.chest.direct>=10&&w.muscles.biceps.direct>=6);
            if(i===0)for(const muscle of split==='ppl'?['biceps','chest']:['chest']){
                const m=w.muscles[muscle];
                if(m.sets<=m.range.target-1)assert.ok(result.violations.some(v=>v.week===1&&v.muscle===muscle));
            }
        }
    }
});

test('dated PPL coordinates row, hip extension, curls and time, and rechecks recovery before saving',async()=>{
    let id=0;
    const config={today:'2026-12-27',newId:()=>'timed-'+(++id),now:()=>Date.parse('2026-12-27T00:00Z')};
    let host=await createSharedEngine(config);
    const call=async(name,value={})=>JSON.parse(await host.call(name,JSON.stringify(value)));
    const draft={state:{kind:0,goal:0,exp:2,split:'ppl',days:3,len:90,mus:{chest:1,biceps:1,triceps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false}};
    const availability={anchorDate:'2026-12-28',minimumHours:18,windows:Array.from({length:28},(_,i)=>({
        start:new Date(Date.UTC(2026,11,28+i,16)).toISOString().slice(0,16)+'Z',minutes:90}))};
    const {result:r,saved}=await call('reviewWeeklyOptimization',{draft,availability});
    assert.equal(saved,undefined);
    assert.equal(r.mayAutoApply,false);
    assert.equal(r.draft.recoverySchedule.priorityTrial,true);
    assert.equal(r.calendar.timeline.length,12);
    assert.ok(r.calendar.timeline.every(d=>d.seconds<=5400&&d.gaps.every(g=>g.hours>=g.required)));
    const gaps=r.calendar.timeline.flatMap(d=>d.gaps.filter(g=>g.muscle==='biceps'));
    assert.ok(gaps.length===7&&gaps.every(g=>g.hours>=48));
    const original=(await call('auditPlanFromDraft',draft)).result;
    const proposed=(await call('auditPlanFromDraft',r.draft)).result;
    assert.deepEqual(proposed.violations,[]);
    for(const [i,w] of proposed.weeks.entries()){
        assert.equal(w.muscles.biceps.direct,8);
        assert.equal(w.muscles.biceps.directDays,2);
        assert.equal(w.muscles.biceps.sets,13);
        for(const [m,v] of Object.entries(original.weeks[i].muscles)){
            assert.ok(w.muscles[m].direct>=v.direct&&w.muscles[m].sets>=v.sets,m);
        }
    }
    const cramped=structuredClone(r.draft);
    cramped.recoverySchedule.offsets={d1:0,d2:2,d3:3};
    const held=await call('createPlanFromDraft',cramped);
    assert.equal(held.saved,undefined);
    assert.equal(held.result.reason,'RECOVERY_HOURS_SHORT');
    const blocked=await call('reviewProgramOptions',{draft,availability,blocked:['biceps']});
    assert.equal(blocked.result.draft.recoverySchedule.priorityTrial,undefined);
    const narrow=structuredClone(availability);
    narrow.windows=narrow.windows.filter((_,i)=>[0,2,3].includes(i%7));
    const fallback=(await call('reviewProgramOptions',{draft,availability:narrow})).result;
    assert.equal(fallback.draft.recoverySchedule.priorityTrial,undefined);
    assert.ok(fallback.attempts.some(a=>a.reason==='RECOVERY_HOURS_SHORT'));
    const accepted=await call('createPlanFromDraft',r.draft);
    assert.equal(accepted.result.status,'transaction_committed');
    host=await createSharedEngine({...config,raw:accepted.saved});
    assert.equal((await call('schedule')).result.fixed,true);
    assert.equal((await call('planCreditReview')).result.weeks[0].muscles.biceps.direct,8);
});

test('advanced curl allocation pursues the direct preference even when pulling already covers the combined target',async()=>{
    let id=0;
    const host=await createSharedEngine({today:'2026-12-28',newId:()=>'curl-'+(++id)});
    const call=async(name,arg)=>JSON.parse(await host.call(name,JSON.stringify(arg))).result;
    // Re-pinned Dec 30 after the merge with main's engine and Haiden's Dec 29
    // Builder picks: 4-day PPL holds 11 direct curl sets (was 12 to 13) and
    // passes its program audit.
    for(const [split,days,floor] of [['full_body',3,[13,13,13,13]],['ppl',4,[11,11,11,11]]]){
        const draft={state:{kind:0,goal:0,exp:2,split,days,len:90,mus:{chest:1,biceps:1,triceps:1}},
            adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false}};
        const audit=await call('auditPlanFromDraft',draft);
        assert.deepEqual(audit.violations,[]);
        const credits=await call('creditReviewFromDraft',draft);
        assert.equal(credits.weeks.length,4);
        for(const [i,w] of credits.weeks.entries()){
            const target=w.directTargets.find(t=>t.muscle==='biceps');
            const curls=w.lifts.filter(e=>EXERCISE_MAP.get(e.exerciseId).movementFamily==='elbow_flexion');
            assert.equal(curls.reduce((n,e)=>n+e.sets,0),w.muscles.biceps.direct);
            assert.ok(target.direct>=floor[i]&&target.direct<=target.preferred);
            assert.equal(target.additionalWholeSets,target.preferred-target.direct);
            assert.ok(w.muscles.biceps.secondary>target.additionalWholeSets);
            assert.ok(w.sessionFit.every(d=>d.withinTime&&d.seconds<=5400));
        }
    }
});

test('a third PPL curl exposure requires elapsed recovery including the week boundary and survives cold reopen',async()=>{
    let id=0;
    const config={today:'2026-12-27',newId:()=>'curl-clock-'+(++id),now:()=>Date.parse('2026-12-27T00:00Z')};
    let host=await createSharedEngine(config);
    const call=async(name,value={})=>JSON.parse(await host.call(name,JSON.stringify(value)));
    const draft={state:{kind:0,goal:0,exp:2,split:'ppl',days:3,len:90,mus:{chest:1,biceps:1,triceps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false}};
    const availability={anchorDate:'2026-12-28',minimumHours:18,windows:Array.from({length:28},(_,i)=>({
        start:new Date(Date.UTC(2026,11,28+i,10+2*(i%7))).toISOString().slice(0,16)+'Z',minutes:90}))};
    const {result:r,saved}=await call('reviewWeeklyOptimization',{draft,availability});
    assert.equal(saved,undefined);
    assert.equal(r.mayAutoApply,false);
    assert.equal(r.draft.recoverySchedule.thirdCurlDay,true);
    const gaps=r.calendar.timeline.flatMap(s=>s.gaps.filter(g=>g.muscle==='biceps'));
    assert.equal(gaps.length,11);
    assert.ok(gaps.every(g=>g.hours>=g.required&&g.required>=48));
    const before=(await call('auditPlanFromDraft',draft)).result;
    const after=(await call('auditPlanFromDraft',r.draft)).result;
    assert.deepEqual(after.violations,[]);
    for(const [i,w] of after.weeks.entries()){
        assert.equal(w.muscles.biceps.directDays,3);
        assert.ok(w.muscles.biceps.direct>=9);
        for(const [m,v] of Object.entries(before.weeks[i].muscles)){
            assert.ok(w.muscles[m].direct>=v.direct&&w.muscles[m].sets>=v.sets,m);
        }
    }
    const unsafe=structuredClone(r.draft);
    unsafe.recoverySchedule.input.byMuscle.biceps=72;
    const held=await call('createPlanFromDraft',unsafe);
    assert.equal(held.saved,undefined);
    assert.equal(held.result.reason,'RECOVERY_HOURS_SHORT');
    const accepted=await call('createPlanFromDraft',r.draft);
    assert.equal(accepted.result.status,'transaction_committed');
    host=await createSharedEngine({...config,raw:accepted.saved});
    const review=(await call('planCreditReview')).result;
    assert.ok(review.weeks.every(w=>w.muscles.biceps.direct>=9&&w.sessionFit.every(d=>d.seconds<=5400)));
});

test('PPL priority work spans both building phases and retains generated sequences',async()=>{
    let n=0;
    const host=await createSharedEngine({today:'2026-12-28',newId:()=>'block-pairs-'+(++n)});
    const call=async(name,value={})=>JSON.parse(await host.call(name,JSON.stringify(value)));
    const draft={state:{kind:1,goal:0,exp:2,split:'ppl',days:4,len:90,mus:{chest:1,biceps:1,triceps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:true,automaticPairing:'ordered_sequence'}};
    const {result:a}=await call('auditPlanFromDraft',draft);
    assert.deepEqual(a.violations,[]);
    assert.equal(a.weeks.length,8);
    for(const [i,w] of a.weeks.entries()){
        assert.equal(w.phase,i<4?'hypertrophy_accumulation':'mixed_accumulation');
        // Re-pinned Dec 30 (main's engine and Haiden's Dec 29 picks): 11
        // direct curl sets, was 12; the plan passes its audit above.
        assert.ok(w.muscles.biceps.direct>=11);
        assert.ok(w.days.every(d=>d.minutes<=90));
    }
    const saved=await call('createPlanFromDraft',draft);
    assert.equal(saved.result.status,'transaction_committed');
    assert.ok(saved.saved);
});

test('verified PPL supersets fit nine dedicated sets in two exposures and require authorization on replay',async()=>{
    let n=0;
    const config={today:'2026-12-27',newId:()=>'paired-curl-'+(++n),now:()=>Date.parse('2026-12-27T00:00Z')};
    let host=await createSharedEngine(config);
    const call=async(name,value={})=>JSON.parse(await host.call(name,JSON.stringify(value)));
    const draft={state:{kind:0,goal:0,exp:2,split:'ppl',days:3,len:90,mus:{chest:1,biceps:1,triceps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:true,automaticPairing:'superset'}};
    const availability={anchorDate:'2026-12-28',minimumHours:18,windows:Array.from({length:28},(_,i)=>({
        start:new Date(Date.UTC(2026,11,28+i,16)).toISOString().slice(0,16)+'Z',minutes:90}))};
    const {result:r}=await call('reviewProgramOptions',{draft,availability});
    assert.equal(r.draft.recoverySchedule.pairedCurlTrial,true);
    assert.equal(r.mayAutoApply,false);
    const gaps=r.calendar.timeline.flatMap(d=>d.gaps.filter(g=>g.muscle==='biceps'));
    assert.equal(gaps.length,7);
    assert.ok(gaps.every(g=>g.hours>=48&&g.hours>=g.required));
    const before=(await call('auditPlanFromDraft',draft)).result;
    const after=(await call('auditPlanFromDraft',r.draft)).result;
    for(const [i,w] of after.weeks.entries()){
        assert.equal(w.muscles.biceps.direct,9);
        assert.equal(w.muscles.biceps.directDays,2);
        assert.ok(w.days.every(d=>d.minutes<=90));
        for(const [m,v] of Object.entries(before.weeks[i].muscles))
            assert.ok(w.muscles[m].direct>=v.direct&&w.muscles[m].sets>=v.sets,m);
    }
    const revoked=structuredClone(r.draft);
    revoked.adv.allowSupersets=false;
    const held=await call('createPlanFromDraft',revoked);
    assert.equal(held.saved,undefined);
    assert.equal(held.result.reason,'SUPERSETS_NOT_AUTHORIZED');
    const saved=await call('createPlanFromDraft',r.draft);
    assert.equal(saved.result.status,'transaction_committed');
    host=await createSharedEngine({...config,raw:saved.saved});
    assert.ok((await call('planCreditReview')).result.weeks.every(w=>w.muscles.biceps.direct===9&&w.sessionFit.every(d=>d.withinTime)));
});

test('dated three-day PPL retains two biceps days across mixed accumulation without paired timing',async()=>{
    let id=0;
    const config={today:'2026-12-27',newId:()=>'cycle-curls-'+(++id),now:()=>Date.parse('2026-12-27T00:00Z')};
    let host=await createSharedEngine(config);
    const call=async(name,value={})=>JSON.parse(await host.call(name,JSON.stringify(value)));
    const draft={state:{kind:1,goal:0,exp:2,split:'ppl',days:3,len:90,mus:{chest:1,biceps:1,triceps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false}};
    const availability={anchorDate:'2026-12-28',minimumHours:18,windows:Array.from({length:56},(_,i)=>({
        start:new Date(Date.UTC(2026,11,28+i,16)).toISOString().slice(0,16)+'Z',minutes:90}))};
    const {result:r,saved}=await call('reviewProgramOptions',{draft,availability});
    assert.equal(saved,undefined);
    assert.equal(r.mayAutoApply,false);
    assert.equal(r.draft.recoverySchedule.priorityTrial,true);
    assert.equal(r.draft.recoverySchedule.chestTrial,true);
    for(const muscle of ['chest','glutes','quads']){
        const intervals=r.calendar.timeline.flatMap(d=>d.gaps.filter(g=>g.muscle===muscle));
        assert.equal(intervals.length,15);
        assert.ok(intervals.every(g=>g.hours>=48));
    }
    const audited=(await call('auditPlanFromDraft',r.draft)).result;
    assert.deepEqual(audited.violations,[]);
    const tampered=structuredClone(r.draft);
    tampered.recoverySchedule.input.byMuscle.chest=18;
    const held=await call('createPlanFromDraft',tampered);
    assert.equal(held.saved,undefined);
    assert.equal(held.result.reason,'CHEST_TRANSFER_UNAVAILABLE');
    assert.equal(r.calendar.timeline.length,24);
    assert.ok(r.calendar.timeline.every(d=>d.seconds<=5400&&d.gaps.every(g=>g.hours>=g.required)));
    const gaps=r.calendar.timeline.flatMap(d=>d.gaps.filter(g=>g.muscle==='biceps'));
    assert.equal(gaps.length,15);
    assert.ok(gaps.every(g=>g.hours>=48));
    const baseline=await createSharedEngine(config);
    const plain=JSON.parse(await baseline.call('createPlanFromDraft',JSON.stringify(draft)));
    assert.equal(plain.result.status,'transaction_committed');
    const original=JSON.parse(await baseline.call('planCreditReview','{}')).result;
    const result=await call('createPlanFromDraft',r.draft);
    assert.equal(result.result.status,'transaction_committed');
    host=await createSharedEngine({...config,raw:result.saved});
    const review=(await call('planCreditReview')).result;
    assert.equal(review.weeks.length,8);
    for(const [i,w] of review.weeks.entries()){
        assert.equal(w.phase,i<4?'hypertrophy_accumulation':'mixed_accumulation');
        assert.equal(w.muscles.biceps.direct,9);
        assert.equal(w.lifts.find(l=>l.exerciseId==='rope-hammer-curl')?.sets,2);
        assert.equal(w.muscles.chest.direct,i<4?12:13);
        assert.ok(audited.weeks[i].muscles.chest.sets>=audited.weeks[i].muscles.chest.range.target);
        assert.ok(w.sessionFit.every(d=>d.withinTime));
        for(const [m,v] of Object.entries(original.weeks[i].muscles)){
            const next=w.muscles[m];
            assert.ok(next.direct>=v.direct&&next.direct+next.secondary>=v.direct+v.secondary,m);
        }
    }
});

test('flexible PPL and custom grow dedicated curls while retaining both grip styles and session caps',async()=>{
    const catalog=[...EXERCISE_MAP.values()];
    assert.ok(brachialisCurl(EXERCISE_MAP.get('reverse-curl')));
    assert.ok(!brachialisCurl(EXERCISE_MAP.get('preacher_curl')));
    assert.equal(curlShare([{exerciseId:'neutral_pulldown',sets:3}],catalog),null);
    let id=0;
    const host=await createSharedEngine({today:'2026-12-28',newId:()=>'flexible-'+(++id)});
    for(const [split,len,minimum,biased] of [['ppl',75,9,5],['custom',90,13,4]]){
        const draft={state:{kind:0,goal:0,exp:2,split,days:4,len,mus:{chest:1,biceps:1,triceps:1}},
            adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false}};
        const call=async name=>JSON.parse(await host.call(name,JSON.stringify(draft))).result;
        const audit=await call('auditPlanFromDraft');
        assert.deepEqual(audit.violations,[]);
        const credits=await call('creditReviewFromDraft');
        assert.equal(credits.weeks.length,4);
        for(const w of credits.weeks){
            const share=curlShare(w.lifts,catalog);
            assert.equal(share.of,w.muscles.biceps.direct);
            assert.ok(share.of>=minimum&&share.sets>=biased&&share.of-share.sets>=minimum-biased);
            assert.ok(w.sessionFit.every(d=>d.withinTime&&d.seconds<=len*60));
            if(split==='ppl'){
                const days=w.lifts.filter(l=>EXERCISE_MAP.get(l.exerciseId).movementFamily==='elbow_flexion').map(l=>l.dayId);
                assert.deepEqual([...new Set(days)],['d2','d4']);
            }
        }
    }
});

test('three-day compound and isolation exchanges preserve back work and stay inside flexible budgets',async()=>{
    let id=0;
    const host=await createSharedEngine({today:'2026-12-28',newId:()=>'exchange-'+(++id)});
    // Re-pinned Dec 30: custom at 105 minutes holds 12 curl sets with 2 hammer
    // (was 13 and 4) once lats keep the audit's ceiling and abs train on two
    // days; its program audit passes.
    for(const [split,len,expected,hammer] of [['ppl',100,[6,6,6,6],2],['custom',90,[10,11,11,11],2],['custom',105,[12,12,12,12],2]]){
        const mus=split==='ppl'?{biceps:1,back:1}:{chest:1,biceps:1,triceps:1};
        const draft={state:{kind:0,goal:0,exp:2,split,days:3,len,mus},
            adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false}};
        const call=async name=>JSON.parse(await host.call(name,JSON.stringify(draft))).result;
        const audit=await call('auditPlanFromDraft');
        const review=await call('creditReviewFromDraft');
        assert.equal(review.weeks.length,4);
        if(len===90)assert.deepEqual(audit.violations,[]);
        for(const [i,w] of review.weeks.entries()){
            const share=curlShare(w.lifts,[...EXERCISE_MAP.values()]);
            assert.equal(share.of,expected[i]);
            assert.equal(share.sets,hammer);
            assert.ok(w.sessionFit.every(d=>d.withinTime&&d.seconds<=len*60));
            assert.ok(w.lifts.some(l=>EXERCISE_MAP.get(l.exerciseId).movementFamily==='vertical_pull'&&EXERCISE_MAP.get(l.exerciseId).flags.compound));
            if(split==='ppl'){
                assert.equal(w.muscles.biceps.secondary,4);
                assert.equal(audit.weeks[i].muscles.biceps.directDays,1);
                assert.ok(audit.weeks[i].muscles.back.direct>=15);
            }
        }
    }
});

test('flexible PPL gates second curl exposure at actual finish plus the reviewed interval',()=>{
    const finish=Date.parse('2026-12-27T22:30Z'),hour=3600000;
    const clock={status:'clock_ready',now:finish+48*hour-1,ends:new Map([['biceps',finish]])};
    const check=(id,h=48)=>flexibleCurlStart({exercises:[{exerciseId:id}]},h,clock);
    assert.equal(check('machine_press'),null);
    assert.equal(check('preacher_curl').detail.eligibleAt,finish+48*hour);
    assert.equal(check('neutral_pulldown').reason,'BICEPS_RECOVERY_REQUIRED');
    clock.now++;
    assert.equal(check('preacher_curl'),null);
    assert.equal(check('rope-hammer-curl',72).reason,'BICEPS_RECOVERY_REQUIRED');
    assert.equal(check('preacher_curl',47).reason,'INVALID_CURL_INTERVAL');
    clock.ends.clear();
    assert.equal(check('cable_curl'),null);
    clock.status='calendar_review_held';
    assert.equal(check('cable_curl').status,'calendar_review_held');
});

test('flexible PPL reviews a whole-week second exposure and persists its interval without fixing dates',async()=>{
    let id=0;
    const config={today:'2026-12-27',newId:()=>'flex-'+(++id),now:()=>Date.parse('2026-12-27T00:00Z')};
    let host=await createSharedEngine(config);
    const call=async(name,value={})=>JSON.parse(await host.call(name,JSON.stringify(value)));
    const draft={state:{kind:0,goal:0,exp:2,split:'ppl',days:3,len:90,mus:{chest:1,biceps:1,triceps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false}};
    const {result:r,saved}=await call('reviewWeeklyOptimization',{draft,allowThirdCurlDay:false});
    assert.equal(saved,undefined);
    assert.equal(r.mayAutoApply,false);
    assert.equal(r.recovery.minimumHours,48);
    assert.equal(r.edits.length,12);
    assert.ok(r.timing.flat().every(d=>d.withinTime&&d.seconds<=5400));
    const original=(await call('auditPlanFromDraft',draft)).result;
    const proposed=(await call('auditPlanFromDraft',r.draft)).result;
    assert.deepEqual(proposed.violations,[]);
    for(const [i,w] of proposed.weeks.entries()){
        assert.equal(original.weeks[i].muscles.biceps.direct,6);
        assert.equal(w.muscles.biceps.direct,8);
        assert.equal(w.muscles.biceps.directDays,2);
        for(const [m,v] of Object.entries(original.weeks[i].muscles))
            assert.ok(w.muscles[m].direct>=v.direct&&w.muscles[m].sets>=v.sets,m);
    }
    const unsafe=structuredClone(r.draft);
    unsafe.flexibleCurlRecovery.minimumHours=47;
    assert.equal((await call('createPlanFromDraft',unsafe)).result.reason,'FLEXIBLE_RECOVERY_REVIEW_REQUIRED');
    const blocked=await call('reviewWeeklyOptimization',{draft,blocked:['biceps']});
    assert.equal(blocked.result.draft?.flexibleCurlRecovery,undefined);
    const accepted=await call('createPlanFromDraft',r.draft);
    assert.equal(accepted.result.status,'transaction_committed');
    assert.ok(accepted.saved.includes('"flexibleCurlHours":48'));
    host=await createSharedEngine({...config,raw:accepted.saved});
    assert.equal((await call('schedule')).result.fixed,false);
    const weeks=(await call('planCreditReview')).result.weeks;
    assert.equal(weeks.length,4);
    for(const w of weeks){
        const share=curlShare(w.lifts,[...EXERCISE_MAP.values()]);
        assert.equal(share.of,8);
        assert.equal(share.sets,2);
    }
    assert.equal((await call('createPlanFromDraft',r.draft)).result.reason,'FLEXIBLE_RECOVERY_REVIEW_REQUIRED');

    // Reopen between visits. Log one working set, skip the rest and verify
    // the second exposure uses the completed workout rather than its start.
    let raw=accepted.saved;
    for(const day of [27,28,29,31]){
        const today='2026-12-'+day;
        let wall=Date.parse(today+'T16:00Z');
        host=await createSharedEngine({...config,raw,today,now:()=>++wall});
        const start=await call('startWorkout');
        if(day===29){
            assert.equal(start.result.reason,'BICEPS_RECOVERY_REQUIRED');
            assert.equal(start.saved,undefined);
            const last=JSON.parse(raw).workspace.finishedWorkouts.at(-1);
            assert.equal(start.result.recovery.eligibleAt,last.finishedAt+48*3600000);
            continue;
        }
        assert.equal(start.result.status,'workout_ready');
        if(day===31)break;
        const exercise=day===27?start.result.exercises[0]:start.result.exercises.find(e=>e.exerciseId==='cable_curl');
        const row=exercise.sets.find(s=>s.kind==='working');
        assert.equal((await call('logSet',{rowId:row.rowId,load:25,reps:10,rir:2})).result.status,'workout_ready');
        const end=await call('finishWorkout');
        assert.equal(end.result.status,'workout_finished');
        raw=end.saved;
    }
});

test('flexible PPL rebuilds three curl days and checks logged finishes through the week boundary',async()=>{
    let id=0;
    const config={today:'2026-12-27',newId:()=>'flex-'+(++id),now:()=>Date.parse('2026-12-27T00:00Z')};
    let host=await createSharedEngine(config);
    const call=async(name,value={})=>JSON.parse(await host.call(name,JSON.stringify(value)));
    const draft={state:{kind:0,goal:0,exp:2,split:'ppl',days:3,len:90,mus:{chest:1,biceps:1,triceps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false}};
    const {result:r,saved}=await call('reviewWeeklyOptimization',{draft});
    assert.equal(saved,undefined);
    assert.equal(r.mayAutoApply,false);
    assert.equal(r.recovery.days,3);
    assert.equal(r.draft.flexibleCurlRecovery.thirdCurlDay,true);
    assert.ok(r.timing.flat().every(day=>day.withinTime&&day.seconds<=5400));
    const alt=r.twoDayAlternative;
    assert.equal(alt.draft.flexibleCurlRecovery.thirdCurlDay,undefined);
    assert.ok(alt.weeklyWorkloadChangeToThree.every(w=>w.elbow<0&&w.shoulder<0&&w.grip===1));
    const impossible=structuredClone(r.draft);
    impossible.flexibleCurlRecovery.minimumHours=55;
    const held=await call('createPlanFromDraft',impossible);
    assert.equal(held.result.reason,'NO_SAFE_FLEXIBLE_TRANSFER');
    assert.equal(held.saved,undefined);
    const accepted=await call('createPlanFromDraft',r.draft);
    assert.equal(accepted.result.status,'transaction_committed');
    let raw=accepted.saved;
    host=await createSharedEngine({...config,raw});
    assert.equal((await call('schedule')).result.fixed,false);
    const weeks=(await call('planCreditReview')).result.weeks;
    assert.equal(weeks.length,4);
    const catalog=[...EXERCISE_MAP.values()];
    for(const w of weeks){
        assert.equal(w.muscles.biceps.direct,9);
        assert.equal(curlShare(w.lifts,catalog).sets,2);
        assert.deepEqual(w.sessionFit.map(d=>curlShare(w.lifts.filter(l=>l.dayId===d.dayId),catalog).of),[2,4,3]);
    }
    for(let day=0;day<=6;day++){
        let now=Date.UTC(2026,11,27+day,12+day);
        host=await createSharedEngine({...config,raw,today:new Date(now).toISOString().slice(0,10),now:()=>++now});
        const start=await call('startWorkout');
        if(day%2){
            assert.equal(start.result.reason,'BICEPS_RECOVERY_REQUIRED');
            assert.equal(start.saved,undefined);
            const last=JSON.parse(raw).workspace.finishedWorkouts.at(-1);
            assert.equal(start.result.recovery.eligibleAt,last.finishedAt+48*3600000);
            continue;
        }
        assert.equal(start.result.status,'workout_ready');
        if(day===6)break;
        const exercise=start.result.exercises.find(e=>EXERCISE_MAP.get(e.exerciseId).movementFamily==='elbow_flexion');
        const row=exercise.sets.find(s=>s.kind==='working');
        assert.equal((await call('logSet',{rowId:row.rowId,load:25,reps:10,rir:2})).result.status,'workout_ready');
        const end=await call('finishWorkout');
        assert.equal(end.result.status,'workout_finished');
        raw=end.saved;
    }
});

test('builder day counts separate candidates from verified fits and allow zero',async()=>{
    let id=0;
    const host=await createSharedEngine({today:'2026-12-28',newId:()=>'counts-'+(++id)});
    const draft={state:{kind:0,goal:0,exp:2,len:20,mus:{chest:1,biceps:1,triceps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false}};
    const {result:r,saved}=JSON.parse(await host.call('builderDayChoices',JSON.stringify({draft,verifyDays:3})));
    assert.equal(saved,undefined);
    assert.equal(r.status,'builder_day_choices_ready');
    const selected=r.choices.find(row=>row.days===3);
    assert.ok(selected.candidates.includes('ppl'));
    assert.equal(selected.verifiedCount,0);
    assert.ok(selected.candidates.every(id=>selected.unavailable.some(x=>x.id===id&&x.reason)));
    for(const row of r.choices){
        assert.equal(new Set(row.candidates).size,row.candidateCount);
        if(row.days!==3)assert.equal(row.verifiedCount,undefined);
    }
});

test('flexible curl search saves real setup time and stops at nine across priorities',async()=>{
    let id=0;
    const host=await createSharedEngine({today:'2026-12-27',newId:()=>'setup-'+(++id)});
    const call=async(name,value)=>JSON.parse(await host.call(name,JSON.stringify(value)));
    for(const [len,mus,sets] of [[70,{biceps:1},9],[75,{chest:1,biceps:1,triceps:1},8],
        [80,{chest:1,biceps:1,triceps:1},9]]){
        const adv={blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false};
        const draft={state:{kind:0,goal:0,exp:2,split:'ppl',days:3,len,mus},adv};
        const {result:r,saved}=await call('reviewWeeklyOptimization',{draft});
        assert.equal(saved,undefined);
        assert.equal(r.recovery?.days,2,len);
        assert.deepEqual(r.setupSecondsSaved,[75,75,75,75]);
        assert.ok(r.timing.flat().every(d=>d.withinTime&&d.seconds<=len*60));
        for(const week of r.comparison.weeks){
            const target=week.changes.find(x=>x.muscle==='biceps');
            assert.equal(target.from,6);
            assert.equal(target.to,sets);
            assert.ok(week.changes.every(m=>m.delta>=0));
        }
        for(const gaps of r.before)assert.equal(gaps.find(t=>t.muscle==='biceps').additionalWholeSets,3);
        for(const gaps of r.after)assert.equal(gaps.find(t=>t.muscle==='biceps')?.additionalWholeSets??0,9-sets);
        assert.equal(r.twoDayAlternative,undefined);
    }
});

test('day picker verifies incrementally and invalidates results on draft or workspace changes',async()=>{
    let id=0;
    const host=await createSharedEngine({today:'2026-12-27',newId:()=>'picker-'+(++id)});
    const draft={state:{kind:0,goal:0,exp:2,len:20,mus:{biceps:1,chest:1,triceps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false}};
    const call=async(method,arg)=>JSON.parse(await host.call(method,JSON.stringify(arg)));
    const step=async (verifyLimit=1)=>{
        const {result:r,saved}=await call('builderDayChoices',{draft,verifyDays:3,verifyLimit});
        assert.equal(saved,undefined);
        assert.equal(r.status,'builder_day_choices_ready');
        return r.choices.find(row=>row.days===3);
    };
    const first=await step();
    assert.equal(first.checkedCount,1);
    assert.equal(first.pending.length,first.candidateCount-1);
    assert.equal(first.recommended,undefined);
    assert.equal(first.verifiedCount,undefined);
    assert.ok(first.unavailable.every(x=>x.hint&&!x.hint.includes('draft is saved')));
    draft.state.days=3;
    draft.state.split='ppl';
    assert.equal((await step()).checkedCount,2);
    const complete=await step(20);
    assert.equal(complete.verifiedCount,0);
    assert.equal(complete.recommended,null);
    assert.deepEqual(await step(),complete);
    draft.state.len=25;
    assert.equal((await step()).checkedCount,1);
    draft.state.len=20;
    assert.deepEqual(await step(),complete);
    assert.equal((await call('checkIn',{feel:'beat_up'})).result.status,'checkin_saved');
    assert.equal((await step()).checkedCount,1);
    assert.equal((await call('builderDayChoices',{draft,verifyDays:3,verifyLimit:0})).result.status,'invalid_verification_limit');
});

test('split ranking compares the weakest priority week and keeps missing evidence neutral',async()=>{
    const {splitFit,rankVerifiedSplits}=await import('./builder-guide.mjs');
    const fit=(id,score,counts,requiresRecoveryReview=false)=>({id,score,requiresRecoveryReview,
        ...splitFit({weeks:counts.map((direct,i)=>({phase:'hypertrophy_accumulation',weekNumber:i+1,
            directTargets:direct===null?[]:[{muscle:'biceps',direct,preferred:9,additionalWholeSets:Math.max(0,9-direct)}],
            sessionFit:[{seconds:4000+i}]}))},['biceps'])});
    const a=fit('a',20,[11,6]),b=fit('b',10,[9,9]),c=fit('c',30,[9,9],true);
    assert.equal(a.prioritySets[0].week,2);
    assert.equal(a.longestSeconds,4001);
    assert.deepEqual(rankVerifiedSplits([a,b,c]).map(v=>v.id),['b','c','a']);
    assert.deepEqual(rankVerifiedSplits([a,b,fit('unknown',15,[null])]).map(v=>v.id),['b','unknown','a']);
});

test('verified day choices rank generated fits and disclose conditional PPL recovery',async()=>{
    let id=0;
    const host=await createSharedEngine({today:'2026-12-27',newId:()=>'rank-'+(++id)});
    const draft={state:{kind:0,goal:0,exp:2,len:90,mus:{chest:1,biceps:1,triceps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:false}};
    const read=async verifyLimit=>{
        const {result:r,saved}=JSON.parse(await host.call('builderDayChoices',JSON.stringify({draft,verifyDays:3,verifyLimit})));
        assert.equal(saved,undefined);
        return r.choices.find(row=>row.days===3);
    };
    const first=await read(1);
    assert.equal(first.verified.length,1);
    assert.equal(first.recommended,undefined);
    const row=await read();
    assert.equal(row.verified.length,row.verifiedCount);
    assert.equal(row.verifiedCount,5);
    // Re-pinned Dec 30 (main's engine and Haiden's Dec 29 picks): plain full
    // body now ranks first of the verified 3-day splits, was full body patterns.
    assert.equal(row.recommended,'full_body');
    assert.ok(row.verified.every(s=>s.longestSeconds>0&&s.longestSeconds<=5400));
    const ppl=row.verified.find(s=>s.id==='ppl');
    assert.equal(ppl.requiresRecoveryReview,true);
    assert.equal(ppl.recovery.minimumHours,48);
    assert.equal(ppl.prioritySets.find(t=>t.muscle==='biceps').direct,9);
    assert.ok(row.unavailable.every(x=>x.hint&&!row.verified.some(s=>s.id===x.id)));
    assert.deepEqual(await read(1),row);
});

test('builder time screen rejects only proven overruns and leaves optional secondary lifts out',async()=>{
    const {builderTimeConflict}=await import('./program-audit.mjs');
    const catalog=[...EXERCISE_MAP.values()];
    const review=(split,len,allowSupersets=false)=>reviewBuilderRequest({
        state:{kind:0,goal:0,exp:2,days:3,split,len,mus:{chest:1,biceps:1,triceps:1}},
        adv:{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets}});
    const full=review('full_body',20);
    const conflict=builderTimeConflict(full,catalog);
    assert.equal(conflict.reason,'REQUIRED_PATTERNS_OVER_CAP');
    assert.equal(conflict.minimumSeconds,1575);
    for(const d of full.normalized.input.days)d.maximumSeconds=1575;
    assert.equal(builderTimeConflict(full,catalog),null);
    assert.equal(builderTimeConflict(review('strength_fb',20),catalog).reason,'PRIMARY_LIFTS_OVER_CAP');
    assert.equal(builderTimeConflict(review('strength_fb',25),catalog),null);
    assert.equal(builderTimeConflict(review('full_body',20,true),catalog),null);
    assert.equal(builderTimeConflict(review('ppl',20),catalog),null);
});

test('catalog credit reuse respects day equipment and independent extension audit',async()=>{
    const {catalogWeekContract}=await import('./catalog-contract.mjs');
    const ex=EXERCISE_MAP.get('cable_curl');
    const input={catalog:[ex],equipment:['cable'],allowBodyweight:false,excludedExerciseIds:[],
        days:['a','b','c'].map(id=>({id,maximumSeconds:1200,overheadSeconds:0,maxVisits:4,maxBarbellVisits:0,
            ...(id==='b'?{equipmentOverride:['dumbbell']}:{})})),
        targets:[{id:'direct.biceps',min:2000,preferred:4000,max:8000,weight:1}],
        visits:['a','b','c'].map(id=>({id,dayId:id,exerciseId:ex.id,requiredSets:0,minimumVisitSets:2,maximumSets:4,
            setupSeconds:45,activeSeconds:35,restSeconds:90}))};
    const result=catalogWeekContract(input);
    assert.equal(result.status,'ready_for_construction');
    assert.deepEqual(result.omitted,[{id:'b',reason:'INELIGIBLE'}]);
    const c=result.contract;
    c.targets.push({id:'fatigue.elbow',min:0,preferred:0,max:6000,weight:1});
    for(const o of c.options){
        o.credits['fatigue.elbow']=500;
        o.extensionCredits={'fatigue.elbow':1000};
    }
    const rows=[{optionId:'a',sets:3},{optionId:'c',sets:2}];
    const audit=auditConstructedWeek(c,rows);
    assert.equal(audit.status,'pass');
    assert.deepEqual(audit.ledgers.map(t=>t.actual),[5000,4500]);
    c.options[0].credits['direct.biceps']=1001;
    assert.deepEqual(auditConstructedWeek(c,rows).issues,['INVALID_CONTRACT']);
});

test('early day picker checks preserve audited fits across experience, equipment, days and priorities',async()=>{
    let id=0;
    const host=await createSharedEngine({today:'2026-12-27',newId:()=>'early-'+(++id)});
    const profiles=[
        [0,'dumbbell',2,35,{chest:1,biceps:1}],
        [1,'home',3,60,{back:1,biceps:1}],
        [2,'full',3,90,{chest:1,biceps:1,triceps:1}],
        [0,'standard',4,45,{quads:1,glutes:1}],
        [1,'dumbbell',5,45,{side_delts:1,triceps:1}],
        [2,'home',6,75,{traps:1,forearms:1}],
        [2,'full',3,20,{chest:1,biceps:1,triceps:1}],
        [1,'standard',4,60,{chest:1,triceps:1}]
    ];
    for(const [exp,equipment,days,len,mus] of profiles){
        const draft={state:{kind:0,goal:0,exp,days,len,mus},adv:{blockWeeks:4,equipment,
            volumeApproach:exp===2?'high_volume':'balanced',allowBodyweight:false,allowSupersets:false}};
        const {result:r,saved}=JSON.parse(await host.call('builderDayChoices',JSON.stringify({draft})));
        assert.equal(saved,undefined);
        const row=r.choices.find(c=>c.days===days);
        const conflicts=row.unavailable.filter(u=>u.minimumSeconds!==undefined);
        assert.equal(conflicts.length,len===20?7:0);
        assert.ok(conflicts.every(u=>u.minimumSeconds>len*60&&!row.candidates.includes(u.id)));
        assert.equal(row.verifiedCount,undefined);
    }
});

test('home upper lower closes the hamstring gap with a timed step-up and keeps every weekly dose',async()=>{
    let id=0;
    const config={today:'2026-12-27',now:()=>Date.parse('2026-12-27T00:00Z'),newId:()=>'home-'+(++id)};
    let host=await createSharedEngine(config);
    const call=async(method,arg={})=>JSON.parse(await host.call(method,JSON.stringify(arg)));
    const draft={state:{kind:0,goal:0,exp:1,days:3,len:60,split:'upper_lower',mus:{back:1,biceps:1}},
        adv:{blockWeeks:4,equipment:'home',volumeApproach:'balanced',allowBodyweight:false,allowSupersets:false}};
    const excluded={...draft,adv:{...draft.adv,excludedExerciseIds:['step-up']}};
    const baseline=(await call('auditPlanFromDraft',excluded)).result;
    const trial=(await call('auditPlanFromDraft',draft)).result;
    assert.deepEqual(trial.violations,[]);
    assert.equal(trial.weeks.length,4);
    for(const [i,w] of trial.weeks.entries()){
        const old=baseline.weeks[i];
        assert.equal(old.muscles.hamstrings.sets,5.5);
        assert.ok(w.muscles.hamstrings.sets>=6);
        assert.equal(w.total,old.total);
        for(const [m,v] of Object.entries(old.muscles)){
            assert.ok(w.muscles[m].direct>=v.direct&&w.muscles[m].sets>=v.sets,m);
        }
        assert.ok(!old.days.some(d=>d.lifts.some(e=>e.exerciseId==='step-up')));
        for(const [j,d] of w.days.entries()){
            const cost=(day,k)=>day.lifts.reduce((n,e)=>n+EXERCISE_MAP.get(e.exerciseId).fatigue[k]*e.sets,0);
            for(const k of Object.keys(EXERCISE_MAP.get('step-up').fatigue))
                assert.ok(cost(d,k)<=cost(old.days[j],k),k);
        }
    }
    const accepted=await call('createPlanFromDraft',draft);
    assert.equal(accepted.result.status,'transaction_committed');
    host=await createSharedEngine({...config,raw:accepted.saved});
    const credits=(await call('planCreditReview')).result;
    assert.equal(credits.weeks.length,4);
    for(const w of credits.weeks){
        assert.equal(w.lifts.find(x=>x.exerciseId==='step-up').sets,2);
        assert.equal(w.lifts.find(x=>x.exerciseId==='bulgarian').sets,4);
        assert.equal(w.sessionFit[1].seconds,3570);
        assert.ok(w.sessionFit.every(d=>d.withinTime));
    }
});

test('novice bench and dumbbell review explains the press shortfall without forcing a split',async()=>{
    let id=0;
    const host=await createSharedEngine({today:'2026-12-27',newId:()=>'novice-'+(++id)});
    const draft={state:{kind:0,goal:0,exp:0,days:2,len:35,mus:{chest:1,biceps:1}},
        adv:{blockWeeks:4,equipment:'dumbbell',volumeApproach:'balanced',allowBodyweight:false,allowSupersets:false}};
    const {result,saved}=JSON.parse(await host.call('builderDayChoices',JSON.stringify({draft,verifyDays:2})));
    assert.equal(saved,undefined);
    const row=result.choices.find(x=>x.days===2);
    assert.equal(row.verifiedCount,0);
    assert.equal(row.recommended,null);
    assert.ok(!row.candidates.includes('full_body_patterns'));
    assert.match(row.unavailable.find(x=>x.id==='full_body_patterns').hint,/Day 2 requires a vertical pull/);
    const issue=row.unavailable.find(x=>x.id==='upper_lower');
    assert.equal(issue.remainingSeconds,65);
    assert.equal(issue.minimumOverrunSeconds,115);
});

test('two-day novice compound fallback passes strict review and survives creation and reopen',async()=>{
    let id=0;
    const config={today:'2026-12-27',newId:()=>'compact-'+(++id)};
    let host=await createSharedEngine(config);
    const call=async(method,arg={})=>JSON.parse(await host.call(method,JSON.stringify(arg)));
    const draft={state:{kind:0,goal:0,exp:0,days:2,len:60,split:'full_body',mus:{chest:1,biceps:1}},
        adv:{blockWeeks:4,equipment:'dumbbell',volumeApproach:'balanced',allowBodyweight:false,allowSupersets:false}};
    const picker=(await call('builderDayChoices',{draft,verifyDays:2})).result.choices.find(x=>x.days===2);
    assert.deepEqual(picker.verified.map(x=>x.id),['full_body']);
    const quality=picker.verified[0].quality;
    assert.equal(quality.strictAudit,'passed');
    assert.equal(quality.priorityStatus,'shortfall');
    assert.deepEqual(quality.gaps.find(t=>t.muscle==='chest'&&t.week===1),
        {muscle:'chest',week:1,direct:4,preferred:7,missing:3});
    assert.deepEqual((await call('previewPlanFromDraft',draft)).result.quality,quality);
    const created=await call('createPlanFromDraft',draft);
    assert.equal(created.result.status,'transaction_committed');
    assert.deepEqual(created.result.quality,quality);
    host=await createSharedEngine({...config,raw:created.saved});
    assert.deepEqual((await call('planQualityReview')).result,quality);
    const credits=(await call('planCreditReview')).result;
    assert.equal(credits.weeks.length,4);
    for(const w of credits.weeks){
        assert.ok(w.sessionFit.every(d=>d.withinTime&&d.seconds<=3600));
        assert.equal(w.lifts.filter(x=>EXERCISE_MAP.get(x.exerciseId).movementFamily==='horizontal_pull').length,2);
        assert.equal(w.lifts.filter(x=>EXERCISE_MAP.get(x.exerciseId).movementFamily==='horizontal_press').length,2);
    }
});

test('priority room increases late direct work without lowering earlier targets or changing the roster',async()=>{
    let id=0;
    const config={today:'2026-12-27',newId:()=>'room-'+(++id)};
    let host=await createSharedEngine(config);
    const call=async(method,arg={})=>JSON.parse(await host.call(method,JSON.stringify(arg)));
    const draft={state:{kind:0,goal:0,exp:1,days:4,len:90,split:'upper_lower',mus:{biceps:1}},
        adv:{blockWeeks:4,equipment:'full',volumeApproach:'balanced',allowBodyweight:false,allowSupersets:false}};
    const choices=reviewBuilderRequest(draft).choices;
    const a=(await call('auditPlanFromDraft',draft)).result;
    assert.deepEqual(a.violations,[]);
    assert.equal(a.quality.strictAudit,'passed');
    assert.equal(a.quality.priorityStatus,'met');
    assert.deepEqual(a.weeks.map(w=>w.muscles.biceps.direct),[9,9,10,10]);
    assert.ok(a.weeks.every(w=>w.days.every(d=>d.minutes<=90)));
    assert.deepEqual((await call('previewPlanFromChoices',choices)).result.quality,a.quality);
    const saved=await call('createPlanFromChoices',choices);
    assert.equal(saved.result.status,'transaction_committed');
    assert.deepEqual(saved.result.quality,a.quality);
    host=await createSharedEngine({...config,raw:saved.saved});
    assert.deepEqual((await call('planQualityReview')).result,a.quality);
    const credits=(await call('planCreditReview')).result;
    assert.deepEqual(credits.weeks.map(w=>w.muscles.biceps.direct),[9,9,10,10]);
});

test('a second priority uses spare time without hiding the first muscle deficit on reopen',async()=>{
    let id=0;
    const config={today:'2026-12-27',newId:()=>'two-priorities-'+(++id)};
    let host=await createSharedEngine(config);
    const call=async(method,arg={})=>JSON.parse(await host.call(method,JSON.stringify(arg)));
    const draft={state:{kind:0,goal:0,exp:1,days:5,len:90,split:'ulppl',mus:{side_delts:1,rear_delts:1,biceps:1}},
        adv:{blockWeeks:4,equipment:'full',volumeApproach:'balanced',allowBodyweight:false,allowSupersets:false}};
    const audit=(await call('auditPlanFromDraft',draft)).result;
    assert.deepEqual(audit.violations,[]);
    assert.equal(audit.quality.strictAudit,'passed');
    assert.equal(audit.quality.priorityStatus,'shortfall');
    assert.deepEqual(audit.quality.gaps.map(g=>[g.week,g.muscle,g.missing]),
        [[1,'rear_delts',1],[2,'rear_delts',1],[3,'rear_delts',2],[4,'rear_delts',2]]);
    const saved=await call('createPlanFromDraft',draft);
    assert.equal(saved.result.status,'transaction_committed');
    host=await createSharedEngine({...config,raw:saved.saved});
    assert.deepEqual((await call('planQualityReview')).result,audit.quality);
    const {weeks}=(await call('planCreditReview')).result;
    // The Upper day's pulldown (Haiden, Dec 29: a pulldown on Upper and on
    // Pull in ULPPL) moves the Upper curl to 4 sets from week one.
    assert.deepEqual(weeks.map(w=>w.muscles.biceps.direct),[10,10,10,10]);
    assert.deepEqual(weeks.map(w=>w.lifts.find(e=>e.slotId==='d1:machine-curl').sets),[4,4,4,4]);
    for(const w of weeks){
        assert.equal(w.muscles.rear_delts.direct,8);
        assert.ok(w.muscles.side_delts.direct>=10);
        assert.equal(w.sessionFit.length,5);
        assert.ok(w.sessionFit.every(d=>d.withinTime&&d.seconds<=5400));
    }
});

test('push and pull balance preserves priorities across days, respects tight caps and survives reopen',async()=>{
    let id=0;
    const config={today:'2026-12-27',newId:()=>'balance-'+(++id)};
    let host=await createSharedEngine(config);
    const call=async(method,arg={})=>JSON.parse(await host.call(method,JSON.stringify(arg)));
    // Dec 30 re-pin (each week passes the audit): lats held to the audit's
    // ceiling and abs on both lower days move a set here and there; the
    // 90-minute week now takes four fly sets to keep push and pull balanced.
    const back={75:[16,16,16,16],90:[19,20,20,20],85:[20,20,20,20]};
    const biceps={75:[8,8,8,8],90:[11,11,11,11],85:[10,10,11,11]};
    for(const [len,exp,days,chest] of [[65,1,3,null],[75,1,4,[10,10,10,10]],[90,2,4,[12,13,13,13]],[85,2,4,[12,12,12,12]]]){
        const mus=len===65||len===90?{back:1,biceps:1}:{biceps:1,back:1,triceps:1};
        const draft={state:{kind:0,goal:0,exp,days,len,split:'upper_lower',mus},
            adv:{blockWeeks:4,equipment:'full',volumeApproach:'balanced',allowBodyweight:false,allowSupersets:false}};
        const a=(await call('auditPlanFromDraft',draft)).result;
        assert.ok(a.weeks.every(w=>w.days.every(d=>d.minutes<=len)));
        if(!chest){
            assert.equal(a.quality.strictAudit,'failed');
            assert.deepEqual(a.quality.rules,['WEEK_PUSH_PULL_BALANCE']);
            continue;
        }
        assert.deepEqual(a.violations,[]);
        assert.deepEqual(a.weeks.map(w=>w.muscles.chest.direct),chest);
        assert.deepEqual(a.weeks.map(w=>w.muscles.back.direct),back[len]);
        assert.deepEqual(a.weeks.map(w=>w.muscles.biceps.direct),biceps[len]);
        if(len===90)assert.ok(a.weeks.every(w=>w.days[0].lifts.some(l=>l.exerciseId==='cable_fly'&&l.sets>=2)));
        if(len!==85)continue;
        assert.ok(a.quality.gaps.some(g=>g.muscle==='back'));
        const saved=await call('createPlanFromDraft',draft);
        assert.equal(saved.result.status,'transaction_committed');
        host=await createSharedEngine({...config,raw:saved.saved});
        assert.deepEqual((await call('planQualityReview')).result,a.quality);
        const {weeks}=(await call('planCreditReview')).result;
        assert.deepEqual(weeks.map(w=>w.muscles.triceps.direct),[11,12,12,12]);
        for(const w of weeks){
            assert.ok(w.sessionFit.every(d=>d.withinTime&&d.seconds<=5100));
            assert.equal(w.lifts.find(l=>l.slotId==='d1:machine_press').sets,5);
            // Dec 30: 5 (was 4) with the fly that keeps push and pull balanced.
            assert.equal(w.lifts.find(l=>l.slotId==='d3:incline_smith').sets,5);
        }
    }
});

test('tight three-day balance exchanges preserve weekly work, equipment and time through reopen',async()=>{
    for(const len of [70,80,85]){
        let id=0;
        const config={today:'2026-12-27',newId:()=>'tight-'+(++id)};
        let host=await createSharedEngine(config);
        const call=async(method,arg={})=>JSON.parse(await host.call(method,JSON.stringify(arg)));
        const draft={state:{kind:0,goal:0,exp:1,days:3,len,split:len===80?'upper_lower':'full_body',
            mus:len===70?{back:1,biceps:1}:{biceps:1,back:1,triceps:1}},
            adv:{blockWeeks:4,equipment:'full',volumeApproach:'balanced',allowBodyweight:false,allowSupersets:false}};
        const a=(await call('auditPlanFromDraft',draft)).result;
        if(len===85){
            for(const w of a.weeks){
                const {upper_back:upper,lats,back,rear_delts:rear}=w.muscles;
                assert.equal(upper.sets,11.2);
                assert.ok(upper.sets<=upper.range.max&&upper.direct>=upper.range.target);
                assert.equal(upper.directDays,2);
                assert.equal(lats.sets,11.2);
                assert.equal(upper.direct,8);
                assert.equal(lats.direct,8);
                assert.equal(back.direct,16);
                assert.ok(back.sets>=18&&rear.sets>=10&&rear.days===3);
            }
            // With the faster movement excluded the overload remains visible.
            const banned={...draft,adv:{...draft.adv,excludedExerciseIds:['reverse-hyper']}};
            const limited=(await call('auditPlanFromDraft',banned)).result;
            assert.ok(limited.quality.rules.includes('WEEK_MUSCLE_HIGH'));
            // Dec 30: a fourth balance set now evens push and pull here; the
            // upper back overload stays visible.
            assert.ok(limited.weeks.every(w=>w.days.every(d=>d.lifts.every(l=>l.exerciseId!=='reverse-hyper'))));
        }
        assert.deepEqual(a.violations,[]);
        if(len===70){
            const banned={...draft,adv:{...draft.adv,excludedExerciseIds:['reverse-hyper']}};
            const limited=(await call('auditPlanFromDraft',banned)).result;
            assert.ok(limited.weeks.every(w=>w.days.every(d=>d.lifts.every(l=>l.exerciseId!=='reverse-hyper'))));
            // Dec 30: a fourth balance set now evens push and pull here too.
            assert.deepEqual(limited.violations.filter(v=>v.rule==='WEEK_PUSH_PULL_BALANCE'),[]);
        }
        const saved=await call('createPlanFromDraft',draft);
        assert.equal(saved.result.status,'transaction_committed');
        host=await createSharedEngine({...config,raw:saved.saved});
        assert.deepEqual((await call('planQualityReview')).result,a.quality);
        const {weeks}=(await call('planCreditReview')).result;
        assert.equal(weeks.length,4);
        for(const [i,w] of weeks.entries()){
            assert.equal(w.sessionFit.length,3);
            assert.ok(w.sessionFit.every(d=>d.withinTime&&d.seconds<=len*60));
            assert.equal(w.lifts.find(e=>e.exerciseId==='reverse-hyper').sets,3);
            assert.equal(w.lifts.find(e=>e.exerciseId==='cable_fly').sets,2);
            assert.ok(w.lifts.every(e=>!EXERCISE_MAP.get(e.exerciseId).flags.bodyweight));
            assert.equal(w.muscles.back.direct,len===70?15:16);
            if(len===85){
                assert.equal(w.muscles.biceps.direct,10);
                assert.equal(w.muscles.triceps.direct,10);
                assert.equal(w.muscles.chest.direct,[11,11,12,13][i]);
                assert.equal(w.lifts.filter(e=>e.exerciseId==='chest_supported_row').length,2);
                continue;
            }
            assert.equal(w.muscles.biceps.direct,len===70?6:i?8:7);
            assert.equal(w.muscles.triceps.direct,(len===70?4:9)+Number(i>0));
            if(len===80){
                assert.equal(w.lifts.find(e=>e.slotId==='d1:machine-ext').sets,[3,4,4,3][i]);
                assert.equal(w.lifts.find(e=>e.slotId==='d2:cable_triceps').sets,[2,2,2,3][i]);
            }
        }
    }
});

test('single weekly gaps are repaired without losing priority work or extending the session',async()=>{
    for(const [len,mus,focus,sets] of [
        [65,{chest:1,quads:1},'chest',10],
        [70,{chest:1,biceps:1,triceps:1},'side_delts',6],
        [70,{chest:1,biceps:1},'triceps',6]
    ]){
        let id=0;
        const config={today:'2026-12-27',newId:()=>'weekly-gap-'+(++id)};
        let host=await createSharedEngine(config);
        const call=async(method,arg={})=>JSON.parse(await host.call(method,JSON.stringify(arg)));
        const draft={state:{kind:0,goal:0,exp:1,days:3,len,split:len===65?'upper_lower':'full_body',mus},
            adv:{blockWeeks:4,equipment:'full',volumeApproach:'balanced',allowBodyweight:false,allowSupersets:false}};
        const a=(await call('auditPlanFromDraft',draft)).result;
        assert.deepEqual(a.violations,[]);
        assert.equal(a.quality.strictAudit,'passed');
        const saved=await call('createPlanFromDraft',draft);
        assert.equal(saved.result.status,'transaction_committed');
        host=await createSharedEngine({...config,raw:saved.saved});
        assert.deepEqual((await call('planQualityReview')).result,a.quality);
        const {weeks}=(await call('planCreditReview')).result;
        assert.equal(weeks.length,4);
        for(const [i,w] of weeks.entries()){
            assert.equal(w.sessionFit.length,3);
            assert.ok(w.sessionFit.every(d=>d.withinTime&&d.seconds<=len*60));
            assert.equal(w.muscles[focus].direct,sets);
            assert.ok(a.weeks[i].muscles[focus].directDays>=2);
            if(len===65){
                assert.equal(w.muscles.quads.direct,9);
                assert.equal(a.weeks[i].muscles.core.directDays,2);
            }else{
                // Dec 30: with triceps a focus too, 70 minutes holds 8 biceps sets
                // (a reported priority gap), as at the last commit.
                assert.equal(w.muscles.biceps.direct,mus.triceps?8:9);
                assert.equal(w.muscles.chest.direct,mus.triceps?8:9);
            }
        }
    }
});
