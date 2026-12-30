// Run with node rewrite-engine/program-grid.mjs [shard index] [shard count].
// One JSON result per draft. A refused draft is never a passing program.
import {BUILDER_SPLITS} from './browser-builder-choices.mjs';
import {reviewBuilderRequest} from './builder-request.mjs';
import {createSharedEngine,createMemoryWorkspaceStore} from './shared-host.mjs';
import {auditFixedSwapWeek} from './plan-operations.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {auditProgram,CORE_RULES} from './program-audit.mjs';
import assert from 'node:assert/strict';
const shard=Number(process.argv[2]??0),count=Number(process.argv[3]??1);
assert.ok(Number.isInteger(shard)&&Number.isInteger(count)&&shard>=0&&shard<count);
const cases=[];
for(const [split,freq] of Object.entries(BUILDER_SPLITS))for(const days of freq){
    const strength=['strength_fb','sbd_power','academy_prep'].includes(split);
    for(const kind of [1,2,0])for(const goal of [2,0,1]){
        const state={split,days,kind,goal,exp:2,len:120,mus:{}};
        const draft={state,adv:{barbellCap:4,rotate:kind===2&&goal>0}};
        const review=reviewBuilderRequest(draft);
        const order=kind===1&&goal===2?0:kind===0&&goal===(strength?1:0)?1:kind===2&&goal===2?2:3;
        cases.push({draft,review,order});
    }
}
let i=0;
for(const [n,{draft,review}] of cases.sort((a,b)=>a.order-b.order).entries()){
    if(n%count!==shard)continue;
    const {split,days,kind,goal,len}=draft.state;
    const log=fields=>console.log(JSON.stringify({split,days,kind,goal,...fields}));
    if(!review.normalized){log({status:'unsupported',reason:review.reason});continue;}
    try{
        const host=await createSharedEngine({today:'2026-12-30',newId:()=>'grid-'+(++i)});
        const r=JSON.parse(await host.call('createPlanFromDraft',JSON.stringify(draft)));
        if(!r.saved){log({status:'refused',reason:r.result?.reason??r.reason??r.error??r.result?.status,detail:r.result?.detail?.reason,message:r.result?.message?.slice(0,300)});process.exitCode=1;continue;}
        const plan=(await (await createMemoryWorkspaceStore(r.saved)).read()).plans[0];
        const expected=review.normalized.input.phases.flatMap(p=>Array(p.weeks).fill(p.phase));
        assert.deepEqual(plan.weeks.map(w=>w.phase),expected);
        let sessions=0,extras=0;
        for(const w of plan.weeks){
            const audit=auditFixedSwapWeek(w,EXERCISES);
            assert.equal(w.audit.status,'pass');
            assert.equal(audit?.status,'pass','re-audit week '+w.absoluteWeek);
            assert.equal(audit.workingSets,w.audit.workingSets);
            for(const d of audit.days){
                assert.ok(d.seconds<=len*60&&d.barbellVisits<=draft.adv.barbellCap);
                assert.equal(d.seconds,w.audit.days.find(x=>x.dayId===d.dayId).seconds);
                sessions++;
            }
            for(const t of audit.ledgers)assert.ok(t.actual>=t.min&&t.actual<=t.max,t.id);
            for(const s of w.sessions)for(const e of s.exercises){
                const p=e.prescription;
                if(p.builderExtension||p.optionalSingle){
                    assert.ok(!p.percentageProtocol&&!['peak','recovery','maintenance'].includes(w.phase));
                    extras++;
                }
            }
        }
        const audit=auditProgram(plan,EXERCISES);
        const rules=[...new Set(audit.violations.map(v=>v.rule))];
        const blockers=rules.filter(rule=>CORE_RULES.includes(rule)||rule==='CYCLE_PHASE_VOLUME_ORDER');
        log({status:blockers.length?'quality_review':'pass',weeks:expected.length,sessions,extras,rules,blockers,
            examples:blockers.map(rule=>audit.violations.find(v=>v.rule===rule))});
        if(blockers.length)process.exitCode=1;
    }catch(e){log({status:'failed',reason:e.message.slice(0,200)});process.exitCode=1;}
}
